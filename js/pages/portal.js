/* Student / Parent portal pages. One script for both roles:
   student sees only their own enrollments, parent only children sharing their CNIC.
   The ?child= parameter is always validated against that allowed set. */
(async function () {
  var role = document.body.dataset.role, page = document.body.dataset.active;
  var session = await ED.shell.init({ role: role, active: page });
  if (!session) return;
  var F = ED.fmt, U = ED.ui, h = F.esc, D = ED.data;
  var ctx = await D.context(session);
  var d = await D.load(['students', 'classes', 'campuses', 'subjects', 'teachers', 'assignments',
    'attendance', 'exams', 'marks', 'gradingScale', 'feeInvoices', 'feePayments', 'announcements', 'paperScans']);

  /* ---- who may this login see? ---- */
  var allowed = d.students.filter(function (s) {
    if (role === 'student') return session.personId && (s.personId || s.id) === session.personId;
    return session.cnic && F.digits(s.fatherCnic) === F.digits(session.cnic);
  });
  /* one entry per child, current-batch enrollment preferred */
  var byPerson = {};
  allowed.forEach(function (s) {
    var k = s.personId || s.id, old = byPerson[k];
    if (!old || (s.sessionId === ctx.activeId && old.sessionId !== ctx.activeId)) byPerson[k] = s;
  });
  var children = Object.keys(byPerson).map(function (k) { return byPerson[k]; })
    .sort(function (a, b) { return a.name.localeCompare(b.name); });

  var TITLES = { attendance: 'Attendance', results: 'Results', analytics: 'Analytics', fees: 'Fees', announcements: 'Announcements' };
  if (!children.length) {
    document.getElementById('content').innerHTML = U.pageHead(TITLES[page] || 'Portal', '') +
      '<section class="card">' + U.empty('students',
        role === 'student' ? 'No student record linked' : 'No children linked to this CNIC',
        'Ask the school office to check your login details.') + '</section>';
    return;
  }
  var wanted = new URLSearchParams(location.search).get('child');
  var child = children.filter(function (c) { return (c.personId || c.id) === wanted; })[0] || children[0];
  var enrollments = allowed.filter(function (s) { return (s.personId || s.id) === (child.personId || child.id); });
  var enrollIds = enrollments.map(function (s) { return s.id; });
  var cls = d.map.classes[child.classId], campus = d.map.campuses[child.campusId];

  function childTabs() {
    if (role !== 'parent' || children.length < 2) return '';
    return '<div class="filters card card-pad"><div class="field"><label for="child-sel">Child</label>' +
      '<select class="select" id="child-sel">' + children.map(function (c) {
        var cc = d.map.classes[c.classId], cp = d.map.campuses[c.campusId];
        return '<option value="' + h(c.personId || c.id) + '"' + (c === child ? ' selected' : '') + '>' +
          h(c.name) + ' | Class ' + h(cc ? F.className(cc) : '-') + (cp ? ' | ' + h(cp.name) : '') + '</option>';
      }).join('') + '</select></div></div>';
  }
  function head(sub) {
    return U.pageHead(TITLES[page], sub) + childTabs();
  }
  function wireTabs() {
    var sel = document.getElementById('child-sel');
    if (sel) sel.addEventListener('change', function () {
      location.href = location.pathname + '?child=' + encodeURIComponent(sel.value);
    });
  }
  function who() {
    return child.name + ' | Class ' + (cls ? F.className(cls) : '-') + ' | Roll no ' + (child.rollNo || '-') +
      (campus ? ' | ' + campus.name + ' campus' : '') + ' | Batch ' + F.batchName(child.sessionId);
  }
  var ATT = { P: ['Present', 'present'], A: ['Absent', 'absent'], L: ['Late', 'late'], LV: ['Leave', 'leave'] };
  function attBadge(code) { var m = ATT[code] || [code, '']; return U.badge(m[0], m[1]); }

  /* ================= Attendance ================= */
  function renderAttendance() {
    var recs = d.attendance.filter(function (a) { return enrollIds.indexOf(a.studentId) >= 0; })
      .sort(function (a, b) { return b.date.localeCompare(a.date); });
    var cur = recs.filter(function (a) { return a.studentId === child.id; });
    var pct = D.attPct(cur);
    var count = function (code) { return cur.filter(function (a) { return a.status === code; }).length; };
    var bySubject = {};
    cur.forEach(function (a) { (bySubject[a.subjectId] = bySubject[a.subjectId] || []).push(a); });
    var subjRows = Object.keys(bySubject).map(function (sid) {
      var list = bySubject[sid], p = D.attPct(list);
      return '<tr><td>' + h(D.subjectName(d.map.subjects, sid)) + '</td><td class="num">' + list.length + '</td>' +
        '<td class="num">' + list.filter(function (a) { return a.status === 'P' || a.status === 'L'; }).length + '</td>' +
        '<td class="num">' + list.filter(function (a) { return a.status === 'A'; }).length + '</td>' +
        '<td class="num">' + (p === null ? '-' : F.pct(p)) + '</td></tr>';
    }).join('');
    var recent = cur.slice(0, 30).map(function (a) {
      return '<tr><td>' + F.date(a.date) + '</td><td>' + h(D.subjectName(d.map.subjects, a.subjectId)) + '</td><td>' + attBadge(a.status) + '</td></tr>';
    }).join('');

    /* ---- month calendar (this batch, selected child only) ---- */
    var byDay = {};
    cur.forEach(function (a) { (byDay[a.date] = byDay[a.date] || []).push(a); });
    var today = F.today(), todayMonth = F.monthKey(today);
    var latest = cur.length ? cur[0].date : today; /* cur is newest-first */
    var earliestMonth = cur.length ? F.monthKey(cur[cur.length - 1].date) : todayMonth;
    var latestMonth = F.monthKey(latest) > todayMonth ? F.monthKey(latest) : todayMonth;
    var calMonth = F.monthKey(latest), selectedDay = cur.length ? latest : today;

    /* One day can hold several subject records. Present+Late reads as Late
       (arrived late, then attended); any other mix is shown as Mixed and
       coloured by the most serious state that day. Tap a day for details. */
    function dayState(list) {
      var codes = {};
      list.forEach(function (a) { codes[a.status] = (codes[a.status] || 0) + 1; });
      var kinds = Object.keys(codes);
      if (kinds.length === 1) return { code: kinds[0], label: kinds[0], name: ATT[kinds[0]][0], cls: ATT[kinds[0]][1] };
      if (kinds.length === 2 && codes.P && codes.L) return { code: 'L', label: 'L', name: 'Late', cls: 'late' };
      var cls = codes.A ? 'absent' : codes.L ? 'late' : 'leave';
      return { code: 'MIX', label: 'Mix', name: 'Mixed', cls: cls };
    }
    function dayDetail(iso) {
      var list = (byDay[iso] || []).slice().sort(function (a, b) {
        return D.subjectName(d.map.subjects, a.subjectId).localeCompare(D.subjectName(d.map.subjects, b.subjectId));
      });
      var st = list.length ? dayState(list) : null;
      var headHtml = '<div class="row-between" style="flex-wrap:wrap"><h3>' + F.date(iso) + '</h3>' +
        (st ? '<span class="badge badge-' + st.cls + '">' + st.name + '</span>' : '') + '</div>';
      if (!list.length) return headHtml + '<p class="small muted" style="margin-top:6px">No attendance recorded on this day.</p>';
      var rows = list.map(function (a) {
        return '<tr><td>' + h(D.subjectName(d.map.subjects, a.subjectId)) + '</td><td>' + attBadge(a.status) + '</td></tr>';
      }).join('');
      return headHtml + '<div class="table-wrap" style="margin-top:8px"><table class="table"><thead><tr><th>Subject</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }
    function paintCalendar() {
      var wrap = document.getElementById('att-cal');
      if (!wrap) return;
      var cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) {
        return '<div class="dow">' + x + '</div>';
      }).join('');
      var lead = (F.dow(calMonth + '-01') + 6) % 7, i, dd;
      for (i = 0; i < lead; i++) cells += '<div class="day empty"></div>';
      for (dd = 1; dd <= F.daysInMonth(calMonth); dd++) {
        var iso = calMonth + '-' + (dd < 10 ? '0' + dd : dd);
        var list = byDay[iso] || [], st = list.length ? dayState(list) : null;
        var title = list.length
          ? list.map(function (a) { return D.subjectName(d.map.subjects, a.subjectId) + ': ' + (ATT[a.status] || [a.status])[0]; }).join(', ')
          : 'No attendance recorded';
        cells += '<button type="button" class="day' + (st ? ' cal-' + st.cls : ' no-rec') +
          (iso === selectedDay ? ' selected' : '') + (iso === today ? ' today' : '') +
          '" data-cal-day="' + iso + '" title="' + h(title) + '" aria-label="' + h(F.date(iso) + ', ' + (st ? st.name : 'no record')) + '"' +
          (iso === selectedDay ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' +
          '<span class="dn">' + dd + '</span><span class="st">' + (st ? st.label : '') + '</span></button>';
      }
      var legend = [['present', 'Present (P)'], ['absent', 'Absent (A)'], ['late', 'Late (L)'],
        ['leave', 'Leave (LV)'], ['mixed', 'Mixed subjects (Mix)']].map(function (x) {
        return '<span><i class="cal-swatch cal-' + x[0] + '"></i>' + x[1] + '</span>';
      }).join('');
      wrap.innerHTML =
        '<div class="row-between cal-nav">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="cal-prev" aria-label="Previous month"' +
            (calMonth <= earliestMonth ? ' disabled' : '') + '>&larr; Prev</button>' +
          '<h3 id="cal-month">' + F.monthLabel(calMonth) + '</h3>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="cal-next" aria-label="Next month"' +
            (calMonth >= latestMonth ? ' disabled' : '') + '>Next &rarr;</button>' +
        '</div>' +
        '<div class="cal" style="margin-top:12px">' + cells + '</div>' +
        '<div class="legend cal-legend">' + legend + '</div>' +
        '<p class="small muted" style="margin-top:8px">Tap a day to see subject-wise attendance. Present and Late count as attended; Leave is left out of the percentage.</p>' +
        '<div id="att-day-detail" style="margin-top:12px">' + dayDetail(selectedDay) + '</div>';
      var prev = document.getElementById('cal-prev'), next = document.getElementById('cal-next');
      if (prev) prev.addEventListener('click', function () { calMonth = F.prevMonth(calMonth); paintCalendar(); });
      if (next) next.addEventListener('click', function () { calMonth = F.nextMonth(calMonth); paintCalendar(); });
      wrap.querySelectorAll('[data-cal-day]').forEach(function (btn) {
        btn.addEventListener('click', function () { selectedDay = btn.dataset.calDay; paintCalendar(); });
      });
    }

    document.getElementById('content').innerHTML = head(who()) +
      '<section class="grid-stats">' +
      U.stat('Attendance', pct === null ? '-' : F.pct(pct), 'This batch', pct === null ? '' : (pct >= ctx.settings.attendanceThreshold ? 'good' : 'bad')) +
      U.stat('Present', count('P'), 'lessons') + U.stat('Absent', count('A'), 'lessons', count('A') ? 'bad' : 'good') +
      U.stat('Late / Leave', count('L') + ' / ' + count('LV'), 'lessons') + '</section>' +
      '<section class="card card-pad"><div class="row-between" style="flex-wrap:wrap"><h3>Attendance calendar</h3>' +
      '<span class="small muted">This batch</span></div><div id="att-cal" style="margin-top:8px"></div></section>' +
      '<section class="card"><div class="card-head"><h3>Subject-wise</h3></div>' +
      (subjRows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Subject</th><th class="num">Lessons</th><th class="num">Attended</th><th class="num">Absent</th><th class="num">Attendance</th></tr></thead><tbody>' + subjRows + '</tbody></table></div>'
        : U.empty('attendance', 'No attendance yet', 'Attendance will appear here once teachers start marking it.')) + '</section>' +
      '<section class="card"><div class="card-head"><h3>Recent records</h3></div>' +
      (recent ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Subject</th><th>Status</th></tr></thead><tbody>' + recent + '</tbody></table></div>'
        : U.empty('attendance', 'No records', '')) + '</section>';
    wireTabs();
    paintCalendar();
  }

  /* ================= Results ================= */
  var TYPE_LABELS = { quiz: 'Quiz', monthly: 'Monthly test', mid: 'Mid-term', final: 'Final', other: 'Other test' };
  function renderResults() {
    var mine = d.marks.filter(function (m) { return enrollIds.indexOf(m.studentId) >= 0; });
    var rows = mine.map(function (m) { return { m: m, e: d.map.exams[m.examId] }; })
      .filter(function (r) { return r.e && r.e.status === 'published'; })
      .sort(function (a, b) { return b.e.date.localeCompare(a.e.date); });
    var groups = [], seen = {};
    rows.forEach(function (r) {
      var k = r.e.name + '|' + r.e.date.slice(0, 7);
      if (!seen[k]) { seen[k] = { name: r.e.name, type: r.e.type, date: r.e.date, items: [] }; groups.push(seen[k]); }
      seen[k].items.push(r);
    });
    var html = groups.map(function (g) {
      var got = 0, total = 0;
      var trs = g.items.map(function (r) {
        var e = r.e, m = r.m, pct = (!m.absent && m.marks !== null) ? m.marks / e.totalMarks * 100 : null;
        if (pct !== null) { got += m.marks; total += e.totalMarks; }
        var scan = d.paperScans.filter(function (x) { return x.examId === e.id && x.studentId === m.studentId && x.pages && x.pages.length && !x.revoked; })[0];
        return '<tr><td>' + h((d.map.subjects[e.subjectId] || {}).name || '-') + '</td>' +
          '<td class="num">' + (m.absent ? U.badge('Absent', 'absent') : m.marks === null ? '-' : m.marks + ' / ' + e.totalMarks) + '</td>' +
          '<td class="num">' + (pct === null ? '-' : F.pct(pct)) + '</td>' +
          '<td>' + (pct === null ? '-' : U.badge('Grade ' + D.gradeFor(pct, d.gradingScale), pct >= ctx.settings.passPercent ? 'present' : 'absent')) + '</td>' +
          '<td>' + (scan ? '<button type="button" class="btn btn-secondary btn-sm" data-paper="' + h(scan.id) + '">View paper</button>' : '<span class="small muted">No paper uploaded</span>') + '</td></tr>';
      }).join('');
      var gpct = total ? got / total * 100 : null;
      return '<section class="card"><div class="card-head"><h3>' + h(g.name) + '</h3>' +
        '<span class="small muted">' + h(TYPE_LABELS[g.type] || g.type) + ' | ' + F.date(g.date) +
        (gpct === null ? '' : ' | Total ' + got + ' / ' + total + ' (' + F.pct(gpct) + ', grade ' + D.gradeFor(gpct, d.gradingScale) + ')') + '</span></div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Subject</th><th class="num">Marks</th><th class="num">Percent</th><th>Grade</th><th>Paper</th></tr></thead><tbody>' + trs + '</tbody></table></div></section>';
    }).join('');
    document.getElementById('content').innerHTML = head(who() + ' | Published results only') +
      (html || '<section class="card">' + U.empty('results', 'No published results yet', 'Results and monthly tests will appear here once the school publishes them.') + '</section>');
    wireTabs();
    document.getElementById('content').addEventListener('click', async function (ev) {
      var btn = ev.target.closest('[data-paper]'); if (!btn) return;
      var scan = d.map.paperScans[btn.dataset.paper];
      /* privacy: the scan must belong to an enrollment this login may see */
      if (!scan || enrollIds.indexOf(scan.studentId) < 0) return;
      var det = await ED.papers.details(scan), pages = await ED.papers.pagesOf(scan);
      if (!det) return;
      var body = '<div class="stack"><div class="small muted">' + h(det.student.name) + ' | ' + h(det.subject) + ' | ' + h(det.exam.name) + ' | ' + F.date(det.exam.date) + '</div>' +
        '<div>' + (det.absent ? U.badge('Absent', 'absent') : det.marks === null ? 'Marks not entered' :
          '<b>' + det.marks + ' / ' + det.exam.totalMarks + '</b> ' + U.badge(F.pct(det.pct) + ' | Grade ' + det.grade, det.pct >= ctx.settings.passPercent ? 'present' : 'absent')) + '</div>' +
        (scan.remark ? '<div class="callout"><span><b>Teacher remark:</b> ' + h(scan.remark) + '</span></div>' : '') +
        (pages.length ? pages.map(function (u, i) {
          return '<div><div class="small muted">Page ' + (i + 1) + ' of ' + pages.length + '</div><img class="paper-img" alt="Paper page ' + (i + 1) + '" src="' + u + '" style="width:100%;border:1px solid var(--border);border-radius:8px"></div>';
        }).join('') : U.empty('inbox', 'No pictures were added', 'The school has not uploaded the paper pages.')) + '</div>';
      U.modal({ title: det.exam.name + ' paper', body: body, size: 'wide', actions: [{ label: 'Close', variant: 'primary', value: true }] });
    });
  }

  /* ================= Analytics / progress ================= */
  function renderAnalytics() {
    var C = ED.charts, pctFmt = function (v) { return Math.round(v) + '%'; };
    /* published exams only, and only this child's enrollments */
    var rows = d.marks.filter(function (m) { return enrollIds.indexOf(m.studentId) >= 0; })
      .map(function (m) { return { m: m, e: d.map.exams[m.examId] }; })
      .filter(function (r) { return r.e && r.e.status === 'published' && !r.m.absent && r.m.marks !== null; })
      .sort(function (a, b) { return a.e.date.localeCompare(b.e.date); });

    /* one point per named exam sitting (all its subjects together) */
    var groups = [], seenG = {};
    rows.forEach(function (r) {
      var k = r.e.name + '|' + r.e.date;
      if (!seenG[k]) { seenG[k] = { name: r.e.name, date: r.e.date, got: 0, total: 0 }; groups.push(seenG[k]); }
      seenG[k].got += r.m.marks; seenG[k].total += r.e.totalMarks;
    });
    groups.forEach(function (g) { g.pct = g.total ? g.got / g.total * 100 : 0; });
    var gotAll = groups.reduce(function (a, g) { return a + g.got; }, 0);
    var totalAll = groups.reduce(function (a, g) { return a + g.total; }, 0);
    var overall = totalAll ? gotAll / totalAll * 100 : null;
    var shortExam = function (g) {
      return g.name.replace(/^Monthly Test\s*-\s*/i, '').replace(/^Final Term$/i, 'Final');
    };

    /* subject-wise performance across published exams */
    var bySub = {};
    rows.forEach(function (r) {
      var name = (d.map.subjects[r.e.subjectId] || {}).name || '-';
      var x = bySub[name] = bySub[name] || { got: 0, total: 0, exams: 0 };
      x.got += r.m.marks; x.total += r.e.totalMarks; x.exams++;
    });
    var subNames = Object.keys(bySub).sort(function (a, b) {
      return (bySub[b].got / bySub[b].total) - (bySub[a].got / bySub[a].total);
    });
    var bestSub = subNames.length ? subNames[0] : null;

    /* attendance: this batch, same records as the calendar */
    var att = d.attendance.filter(function (a) { return a.studentId === child.id; });
    var attPct = D.attPct(att);
    var attCount = function (code) { return att.filter(function (a) { return a.status === code; }).length; };
    var byMonth = {};
    att.forEach(function (a) { (byMonth[F.monthKey(a.date)] = byMonth[F.monthKey(a.date)] || []).push(a); });
    var months = Object.keys(byMonth).sort().slice(-6);
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var monthShort = function (ym) { return MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(2, 4); };

    var trend = groups.length >= 2
      ? C.line({ labels: groups.map(shortExam), series: [{ name: 'Result', values: groups.map(function (g) { return g.pct; }) }],
          max: 100, min: 0, fmt: pctFmt, label: 'Published exam percentage over time', empty: 'No published results yet' })
      : C.bar({ labels: groups.map(shortExam), series: [{ name: 'Result', values: groups.map(function (g) { return g.pct; }) }],
          max: 100, fmt: pctFmt, label: 'Published exam percentage', empty: 'No published results yet' });

    document.getElementById('content').innerHTML = head(who() + ' | Published results only') +
      '<section class="grid-stats">' +
      U.stat('Overall result', overall === null ? '-' : F.pct(overall),
        groups.length ? groups.length + ' published exam' + (groups.length === 1 ? '' : 's') : 'No published exams yet',
        overall === null ? '' : (overall >= ctx.settings.passPercent ? 'good' : 'bad')) +
      U.stat('Grade', overall === null ? '-' : D.gradeFor(overall, d.gradingScale), 'Across published exams') +
      U.stat('Best subject', bestSub ? h(bestSub) : '-',
        bestSub ? F.pct(bySub[bestSub].got / bySub[bestSub].total * 100) + ' average' : 'No published results yet') +
      U.stat('Attendance', attPct === null ? '-' : F.pct(attPct), 'This batch',
        attPct === null ? '' : (attPct >= ctx.settings.attendanceThreshold ? 'good' : 'bad')) +
      '</section>' +
      '<section class="card chart-card chart"><h3>Exam progress</h3>' + trend +
        (groups.length ? '<p class="small muted" style="margin-top:8px">' + groups.map(function (g) {
          return h(g.name) + ' (' + F.date(g.date) + '): ' + F.pct(g.pct);
        }).join(' &middot; ') + '</p>' : '') + '</section>' +
      '<div class="grid-2">' +
        '<section class="card chart-card chart"><h3>Subject-wise performance</h3>' +
          C.bar({ labels: subNames, series: [{ name: 'Average', color: 'var(--c6)',
            values: subNames.map(function (n) { return bySub[n].got / bySub[n].total * 100; }) }],
            max: 100, fmt: pctFmt, label: 'Subject-wise performance', empty: 'No published results yet' }) + '</section>' +
        '<section class="card chart-card chart"><h3>Attendance breakdown</h3>' +
          C.donut({ items: [
            { label: 'Present', value: attCount('P'), color: 'var(--c2)' },
            { label: 'Absent', value: attCount('A'), color: 'var(--c4)' },
            { label: 'Late', value: attCount('L'), color: 'var(--c3)' },
            { label: 'Leave', value: attCount('LV'), color: 'var(--c5)' }],
            center: attPct === null ? '-' : F.pct(attPct), centerSub: 'attendance',
            label: 'Attendance breakdown', empty: 'No attendance yet this batch' }) + '</section>' +
      '</div>' +
      '<section class="card chart-card chart"><h3>Monthly attendance</h3>' +
        C.bar({ labels: months.map(monthShort), series: [{ name: 'Attendance', color: 'var(--c5)',
          values: months.map(function (m) { var p = D.attPct(byMonth[m]); return p === null ? 0 : p; }) }],
          max: 100, fmt: pctFmt, label: 'Monthly attendance', empty: 'No attendance yet this batch' }) +
        '<p class="small muted" style="margin-top:8px">Present and Late count as attended; Leave is left out of the percentage.</p></section>';
    wireTabs();
  }

  /* ================= Fees ================= */
  function renderFees() {
    var invs = d.feeInvoices.filter(function (i) { return enrollIds.indexOf(i.studentId) >= 0; })
      .sort(function (a, b) { return b.month.localeCompare(a.month); });
    var pays = d.feePayments.filter(function (p) { return enrollIds.indexOf(p.studentId) >= 0; })
      .sort(function (a, b) { return b.date.localeCompare(a.date); });
    var total = invs.reduce(function (a, i) { return a + i.total; }, 0);
    var paid = invs.reduce(function (a, i) { return a + i.paid; }, 0);
    var pending = invs.reduce(function (a, i) { return a + D.invoiceBalance(i); }, 0);
    var invRows = invs.map(function (i) {
      var st = D.invoiceStatus(i);
      return '<tr><td>' + F.monthLabel(i.month) + '<div class="cell-sub">' +
        h((i.items || []).map(function (x) { return x.head; }).join(', ')) + '</div></td>' +
        '<td class="num">' + F.currency(i.total) + '</td><td class="num">' + F.currency(i.paid) + '</td>' +
        '<td class="num">' + F.currency(D.invoiceBalance(i)) + '</td>' +
        '<td>' + U.badge(st === 'paid' ? 'Paid' : st === 'partial' ? 'Partial' : 'Unpaid', st === 'paid' ? 'present' : st === 'partial' ? 'late' : 'absent') +
        '<div class="cell-sub">Due ' + F.date(i.dueDate) + '</div></td></tr>';
    }).join('');
    var payRows = pays.map(function (p) {
      return '<tr><td>' + F.date(p.date) + '</td><td>' + h(p.receiptNo || '-') + '</td><td>' + h(p.method || '-') + '</td>' +
        '<td>' + h(p.receivedBy || '-') + '</td><td class="num">' + F.currency(p.amount) + '</td></tr>';
    }).join('');
    document.getElementById('content').innerHTML = head(who()) +
      '<section class="grid-stats">' + U.stat('Total billed', F.currency(total), invs.length + ' invoices') +
      U.stat('Paid', F.currency(paid), '', 'good') +
      U.stat('Pending', F.currency(pending), pending ? 'Please clear at the office' : 'All clear', pending ? 'bad' : 'good') + '</section>' +
      '<section class="card"><div class="card-head"><h3>Invoices</h3></div>' +
      (invRows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Month</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody>' + invRows + '</tbody></table></div>'
        : U.empty('fees', 'No invoices yet', 'Fee invoices will appear here.')) + '</section>' +
      '<section class="card"><div class="card-head"><h3>Payments</h3></div>' +
      (payRows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Receipt</th><th>Method</th><th>Received by</th><th class="num">Amount</th></tr></thead><tbody>' + payRows + '</tbody></table></div>'
        : U.empty('fees', 'No payments yet', '')) + '</section>';
    wireTabs();
  }

  /* ================= Announcements ================= */
  function newsFor(enroll) {
    return d.announcements.filter(function (a) {
      return a.audience === 'all' || a.audience === enroll.classId || a.audience === enroll.campusId;
    }).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
  }
  function renderAnnouncements() {
    var list = role === 'parent' && children.length > 1
      ? d.announcements.filter(function (a) {
          return a.audience === 'all' || children.some(function (c) { return a.audience === c.classId || a.audience === c.campusId; });
        }).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); })
      : newsFor(child);
    var html = list.map(function (a) {
      var label = a.audience === 'all' ? 'Everyone' : d.map.classes[a.audience] ? 'Class ' + F.className(d.map.classes[a.audience])
        : d.map.campuses[a.audience] ? d.map.campuses[a.audience].name + ' campus' : 'School';
      return '<article class="card announce"><div class="row-between"><h3>' + h(a.title) + '</h3>' + U.badge(label, 'primary') + '</div>' +
        '<p>' + h(a.body) + '</p><div class="small muted">' + h(a.createdByName || '') + ' | ' + F.date(a.createdAt) + '</div></article>';
    }).join('');
    document.getElementById('content').innerHTML = head(role === 'parent' ? 'Notices for your children' : who()) +
      (html || '<section class="card">' + U.empty('announce', 'No announcements', 'School notices will appear here.') + '</section>');
    wireTabs();
  }

  ({ attendance: renderAttendance, results: renderResults, analytics: renderAnalytics, fees: renderFees,
     announcements: renderAnnouncements }[page] || renderAnnouncements)();
})();
