/* Student / Parent portal pages. One script for both roles:
   student sees only their own enrollments, parent only children sharing their CNIC.
   The ?child= parameter is always validated against that allowed set; parents
   with more than one child may also pick ?child=all (aggregate view, grouped
   by child). Attendance is once per day: legacy subject-wise records, if any
   survive the migration, are collapsed to a single daily record here too. */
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
  function personKey(s) { return s.personId || s.id; }
  /* one entry per child, current-batch enrollment preferred */
  var byPerson = {};
  allowed.forEach(function (s) {
    var k = personKey(s), old = byPerson[k];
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
  var params = new URLSearchParams(location.search);
  var wanted = params.get('child');
  /* 'all' is only valid for a parent with more than one allowed child */
  var isAll = role === 'parent' && children.length > 1 && wanted === 'all';
  var child = children.filter(function (c) { return personKey(c) === wanted; })[0] || children[0];
  var selected = isAll ? children : [child];
  var allowedEnrollIds = allowed.map(function (s) { return s.id; });

  function enrollmentsOf(c) {
    return allowed.filter(function (s) { return personKey(s) === personKey(c); });
  }
  function enrollIdsOf(c) { return enrollmentsOf(c).map(function (s) { return s.id; }); }
  function classOf(c) { return d.map.classes[c.classId]; }
  function campusOf(c) { return d.map.campuses[c.campusId]; }
  function childSub(c) {
    var cls = classOf(c), campus = campusOf(c);
    return 'Class ' + (cls ? F.className(cls) : '-') + ' | Roll no ' + (c.rollNo || '-') +
      (campus ? ' | ' + campus.name + ' campus' : '') + ' | Batch ' + F.batchName(c.sessionId);
  }
  function who() {
    if (isAll) return 'All children (' + children.length + '): ' + children.map(function (c) { return c.name; }).join(', ');
    return child.name + ' | ' + childSub(child);
  }
  function childHeading(c, extra) {
    var campus = campusOf(c);
    return '<section class="card card-pad"><div class="row-between" style="flex-wrap:wrap"><div>' +
      '<h3 style="margin:0">' + h(c.name) + '</h3><div class="small muted">' + h(childSub(c)) + '</div></div>' +
      '<span class="row" style="flex-wrap:wrap">' + (extra || '') +
      (campus ? U.badge(campus.name, 'primary') : '') + '</span></div></section>';
  }

  function childTabs(extra) {
    if (role !== 'parent' || children.length < 2) return extra ? '<div class="filters card card-pad">' + extra + '</div>' : '';
    return '<div class="filters card card-pad"><div class="field"><label for="child-sel">Child</label>' +
      '<select class="select" id="child-sel">' +
      '<option value="all"' + (isAll ? ' selected' : '') + '>All children (' + children.length + ')</option>' +
      children.map(function (c) {
        var cc = classOf(c), cp = campusOf(c);
        return '<option value="' + h(personKey(c)) + '"' + (!isAll && c === child ? ' selected' : '') + '>' +
          h(c.name) + ' | Class ' + h(cc ? F.className(cc) : '-') + (cp ? ' | ' + h(cp.name) : '') + '</option>';
      }).join('') + '</select></div>' + (extra || '') + '</div>';
  }
  function head(sub, extra) {
    return U.pageHead(TITLES[page], sub) + childTabs(extra);
  }
  function wireTabs() {
    var sel = document.getElementById('child-sel');
    var campusSel = document.getElementById('campus-sel');
    if (sel) sel.addEventListener('change', function () {
      var url = location.pathname + '?child=' + encodeURIComponent(sel.value);
      /* the analytics campus filter only applies to the All-children view */
      if (sel.value === 'all' && campusSel && campusSel.value) url += '&campus=' + encodeURIComponent(campusSel.value);
      location.href = url;
    });
    if (campusSel) campusSel.addEventListener('change', function () {
      location.href = location.pathname + '?child=all' +
        (campusSel.value ? '&campus=' + encodeURIComponent(campusSel.value) : '');
    });
  }

  /* ---- daily attendance helpers ---- */
  var ATT = { P: ['Present', 'present'], A: ['Absent', 'absent'], L: ['Late', 'late'], LV: ['Leave', 'leave'] };
  function attBadge(code) { var m = ATT[code] || [code, '']; return U.badge(m[0], m[1]); }
  function timeField(a, names) {
    for (var i = 0; i < names.length; i++) if (a[names[i]]) return a[names[i]];
    return '';
  }
  function fmtTime(v) {
    if (!v) return '-';
    v = String(v);
    if (/^\d{1,2}:\d{2}/.test(v)) return (v.length === 4 ? '0' : '') + v.slice(0, 5);
    if (v.indexOf('T') >= 0 && !isNaN(new Date(v))) return F.time(v);
    return v;
  }
  /* Collapse to one record per student per day. New daily records pass through
     unchanged (checkIn/checkOut kept); any legacy subject-wise rows for the
     same day merge: attended (P/L) vs absent majority wins, Late beats Present,
     Leave only when nothing else was recorded. */
  function dailyAttendance(records) {
    var byKey = {}, order = [];
    records.forEach(function (a) {
      var k = a.studentId + '|' + a.date;
      if (!byKey[k]) {
        byKey[k] = { studentId: a.studentId, date: a.date, statuses: [], checkIn: '', checkOut: '' };
        order.push(byKey[k]);
      }
      var day = byKey[k];
      day.statuses.push(a.status);
      var ci = timeField(a, ['checkIn', 'checkInTime', 'inTime', 'arrivalTime']);
      var co = timeField(a, ['checkOut', 'checkOutTime', 'outTime', 'departureTime']);
      if (ci && (!day.checkIn || String(ci) < String(day.checkIn))) day.checkIn = ci;
      if (co && (!day.checkOut || String(co) > String(day.checkOut))) day.checkOut = co;
    });
    order.forEach(function (day) {
      var n = function (code) { return day.statuses.filter(function (s) { return s === code; }).length; };
      var attended = n('P') + n('L');
      day.status = attended && attended >= n('A') ? (n('L') ? 'L' : 'P')
        : n('A') ? 'A' : n('LV') ? 'LV' : day.statuses[0];
      delete day.statuses;
    });
    return order.sort(function (a, b) { return b.date.localeCompare(a.date); });
  }
  /* this batch (the child's current enrollment), newest first */
  function attDailyFor(c) {
    return dailyAttendance(d.attendance.filter(function (a) { return a.studentId === c.id; }));
  }
  function attCount(recs, code) { return recs.filter(function (a) { return a.status === code; }).length; }

  /* ---- fees / results summaries per child (all of the child's enrollments) ---- */
  function feeStatsFor(c) {
    var ids = enrollIdsOf(c), today = F.today();
    var invs = d.feeInvoices.filter(function (i) { return ids.indexOf(i.studentId) >= 0; })
      .sort(function (a, b) { return b.month.localeCompare(a.month); });
    var pays = d.feePayments.filter(function (p) { return ids.indexOf(p.studentId) >= 0; })
      .sort(function (a, b) { return b.date.localeCompare(a.date); });
    var overdueInvs = invs.filter(function (i) { return i.dueDate && i.dueDate < today && D.invoiceBalance(i) > 0; });
    return {
      invs: invs, pays: pays,
      total: invs.reduce(function (a, i) { return a + i.total; }, 0),
      paid: invs.reduce(function (a, i) { return a + i.paid; }, 0),
      pending: invs.reduce(function (a, i) { return a + D.invoiceBalance(i); }, 0),
      overdue: overdueInvs.reduce(function (a, i) { return a + D.invoiceBalance(i); }, 0),
      overdueCount: overdueInvs.length
    };
  }
  function isOverdue(inv) {
    return inv.dueDate && inv.dueDate < F.today() && D.invoiceBalance(inv) > 0;
  }
  /* published results only */
  function resultRowsFor(c) {
    var ids = enrollIdsOf(c);
    return d.marks.filter(function (m) { return ids.indexOf(m.studentId) >= 0; })
      .map(function (m) { return { m: m, e: d.map.exams[m.examId] }; })
      .filter(function (r) { return r.e && r.e.status === 'published'; });
  }
  function resultOverallFor(c) {
    var got = 0, total = 0, sittings = {};
    resultRowsFor(c).forEach(function (r) {
      sittings[r.e.name + '|' + r.e.date] = 1;
      if (!r.m.absent && r.m.marks !== null) { got += r.m.marks; total += r.e.totalMarks; }
    });
    return { pct: total ? got / total * 100 : null, got: got, total: total, exams: Object.keys(sittings).length };
  }

  /* pager in the existing .table-foot style (see components.js data table) */
  function pagerHtml(attr, pg, pages, total, size) {
    return '<div class="table-foot"><span>' + ((pg - 1) * size + 1) + '-' +
      Math.min(pg * size, total) + ' of ' + total + ' days</span>' +
      '<span class="row"><button type="button" class="btn btn-secondary btn-sm" data-' + attr + '="prev"' +
      (pg === 1 ? ' disabled' : '') + '>Previous</button><span>Page ' + pg + ' of ' + pages + '</span>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-' + attr + '="next"' +
      (pg === pages ? ' disabled' : '') + '>Next</button></span></div>';
  }

  /* ================= Attendance ================= */
  function renderAttendance() {
    /* daily records for the selected child / all children, newest first */
    var perChild = selected.map(function (c) { return { child: c, recs: attDailyFor(c) }; });
    var recs = [];
    perChild.forEach(function (x) {
      x.recs.forEach(function (a) { recs.push(Object.assign({ childName: x.child.name }, a)); });
    });
    recs.sort(function (a, b) {
      return b.date.localeCompare(a.date) || a.childName.localeCompare(b.childName);
    });
    var pct = D.attPct(recs);

    /* ---- recent records, paginated (10 per page) ---- */
    var PAGE_SIZE = 10, attPage = 1;
    function paintRecent() {
      var wrap = document.getElementById('att-recent');
      if (!wrap) return;
      if (!recs.length) {
        wrap.innerHTML = U.empty('attendance', 'No records', 'Daily attendance will appear here once the school starts marking it.');
        return;
      }
      var pages = Math.max(1, Math.ceil(recs.length / PAGE_SIZE));
      if (attPage > pages) attPage = pages;
      if (attPage < 1) attPage = 1;
      var rows = recs.slice((attPage - 1) * PAGE_SIZE, attPage * PAGE_SIZE).map(function (a) {
        return '<tr><td>' + F.date(a.date) + '</td>' +
          (isAll ? '<td>' + h(a.childName) + '</td>' : '') +
          '<td>' + attBadge(a.status) + '</td>' +
          '<td>' + h(fmtTime(a.checkIn)) + '</td><td>' + h(fmtTime(a.checkOut)) + '</td></tr>';
      }).join('');
      wrap.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th>' +
        (isAll ? '<th>Child</th>' : '') +
        '<th>Status</th><th>Check-in</th><th>Check-out</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        pagerHtml('att-page', attPage, pages, recs.length, PAGE_SIZE);
      wrap.querySelectorAll('[data-att-page]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          attPage += btn.dataset.attPage === 'next' ? 1 : -1;
          paintRecent();
        });
      });
    }

    /* ---- month calendar (single child only, one daily record per day) ---- */
    var calHtml = '';
    var paintCalendar = null;
    if (!isAll) {
      var cur = perChild[0].recs;
      var byDay = {};
      cur.forEach(function (a) { byDay[a.date] = a; });
      var today = F.today(), todayMonth = F.monthKey(today);
      var latest = cur.length ? cur[0].date : today; /* cur is newest-first */
      var earliestMonth = cur.length ? F.monthKey(cur[cur.length - 1].date) : todayMonth;
      var latestMonth = F.monthKey(latest) > todayMonth ? F.monthKey(latest) : todayMonth;
      var calMonth = F.monthKey(latest), selectedDay = cur.length ? latest : today;

      function dayDetail(iso) {
        var a = byDay[iso];
        var headHtml = '<div class="row-between" style="flex-wrap:wrap"><h3>' + F.date(iso) + '</h3>' +
          (a ? attBadge(a.status) : '') + '</div>';
        if (!a) return headHtml + '<p class="small muted" style="margin-top:6px">No attendance recorded on this day.</p>';
        return headHtml + '<div class="row" style="flex-wrap:wrap;gap:16px;margin-top:8px">' +
          '<div><div class="stat-label">Check-in</div><div class="stat-value">' + h(fmtTime(a.checkIn)) + '</div></div>' +
          '<div><div class="stat-label">Check-out</div><div class="stat-value">' + h(fmtTime(a.checkOut)) + '</div></div></div>';
      }
      paintCalendar = function () {
        var wrap = document.getElementById('att-cal');
        if (!wrap) return;
        var cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) {
          return '<div class="dow">' + x + '</div>';
        }).join('');
        var lead = (F.dow(calMonth + '-01') + 6) % 7, i, dd;
        for (i = 0; i < lead; i++) cells += '<div class="day empty"></div>';
        for (dd = 1; dd <= F.daysInMonth(calMonth); dd++) {
          var iso = calMonth + '-' + (dd < 10 ? '0' + dd : dd);
          var a = byDay[iso], m = a ? (ATT[a.status] || [a.status, '']) : null;
          var title = F.date(iso) + ' | ' + (a ? m[0] + (a.checkIn ? ' | Check-in ' + fmtTime(a.checkIn) : '') +
            (a.checkOut ? ' | Check-out ' + fmtTime(a.checkOut)
              : a.checkIn ? ' | Check-out pending' : '') : 'No attendance recorded');
          cells += '<button type="button" class="day' + (m ? ' cal-' + m[1] : ' no-rec') +
            (iso === selectedDay ? ' selected' : '') + (iso === today ? ' today' : '') +
            '" data-cal-day="' + iso + '" title="' + h(title) + '" aria-label="' + h(F.date(iso) + ', ' + (m ? m[0] : 'no record')) + '"' +
            (iso === selectedDay ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' +
            '<span class="dn">' + dd + '</span><span class="st">' + (a ? a.status : '') + '</span></button>';
        }
        var legend = [['present', 'Present (P)', 'Present — counts as attended'],
          ['absent', 'Absent (A)', 'Absent — counts against attendance'],
          ['late', 'Late (L)', 'Late — counts as attended'],
          ['leave', 'Leave (LV)', 'Leave — left out of the attendance percentage']].map(function (x) {
          return '<span title="' + h(x[2]) + '"><i class="cal-swatch cal-' + x[0] + '"></i>' + x[1] + '</span>';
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
          '<p class="small muted" style="margin-top:8px">Attendance is marked once a day. Tap a day for its check-in and check-out times. Present and Late count as attended; Leave is left out of the percentage.</p>' +
          '<div id="att-day-detail" style="margin-top:12px">' + dayDetail(selectedDay) + '</div>';
        var prev = document.getElementById('cal-prev'), next = document.getElementById('cal-next');
        if (prev) prev.addEventListener('click', function () { calMonth = F.prevMonth(calMonth); paintCalendar(); });
        if (next) next.addEventListener('click', function () { calMonth = F.nextMonth(calMonth); paintCalendar(); });
        wrap.querySelectorAll('[data-cal-day]').forEach(function (btn) {
          btn.addEventListener('click', function () { selectedDay = btn.dataset.calDay; paintCalendar(); });
        });
      };
      calHtml = '<section class="card card-pad"><div class="row-between" style="flex-wrap:wrap"><h3>Attendance calendar</h3>' +
        '<span class="small muted">This batch</span></div><div id="att-cal" style="margin-top:8px"></div></section>';
    }

    /* All mode: per-child day counts instead of a shared calendar */
    var perChildHtml = '';
    if (isAll) {
      var rows = perChild.map(function (x) {
        var p = D.attPct(x.recs), cls = classOf(x.child), campus = campusOf(x.child);
        return '<tr><td>' + h(x.child.name) + '<div class="cell-sub">Class ' + h(cls ? F.className(cls) : '-') +
          (campus ? ' | ' + h(campus.name) : '') + '</div></td>' +
          '<td class="num">' + attCount(x.recs, 'P') + '</td><td class="num">' + attCount(x.recs, 'A') + '</td>' +
          '<td class="num">' + attCount(x.recs, 'L') + '</td><td class="num">' + attCount(x.recs, 'LV') + '</td>' +
          '<td class="num">' + (p === null ? '-' : F.pct(p)) + '</td>' +
          '<td><a class="btn btn-secondary btn-sm" href="attendance.html?child=' + encodeURIComponent(personKey(x.child)) + '">Calendar</a></td></tr>';
      }).join('');
      perChildHtml = '<section class="card"><div class="card-head"><h3>Attendance by child</h3>' +
        '<span class="small muted">Pick a child above for their calendar</span></div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Child</th><th class="num">Present days</th>' +
        '<th class="num">Absent days</th><th class="num">Late days</th><th class="num">Leave days</th>' +
        '<th class="num">Attendance</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
    }

    document.getElementById('content').innerHTML = head(who()) +
      '<section class="grid-stats">' +
      U.stat(isAll ? 'Attendance (all children)' : 'Attendance', pct === null ? '-' : F.pct(pct), 'This batch', pct === null ? '' : (pct >= ctx.settings.attendanceThreshold ? 'good' : 'bad')) +
      U.stat('Present', attCount(recs, 'P'), 'days') +
      U.stat('Absent', attCount(recs, 'A'), 'days', attCount(recs, 'A') ? 'bad' : 'good') +
      U.stat('Late / Leave', attCount(recs, 'L') + ' / ' + attCount(recs, 'LV'), 'days') + '</section>' +
      calHtml + perChildHtml +
      '<section class="card"><div class="card-head"><h3>Recent records</h3>' +
      '<span class="small muted">Daily attendance, newest first</span></div><div id="att-recent"></div></section>';
    wireTabs();
    if (paintCalendar) paintCalendar();
    paintRecent();
  }

  /* ================= Results ================= */
  var TYPE_LABELS = { quiz: 'Quiz', monthly: 'Monthly test', mid: 'Mid-term', final: 'Final', other: 'Other test' };
  function resultsHtmlFor(c) {
    var rows = resultRowsFor(c).sort(function (a, b) { return b.e.date.localeCompare(a.e.date); });
    var groups = [], seen = {};
    rows.forEach(function (r) {
      var k = r.e.name + '|' + r.e.date.slice(0, 7);
      if (!seen[k]) { seen[k] = { name: r.e.name, type: r.e.type, date: r.e.date, items: [] }; groups.push(seen[k]); }
      seen[k].items.push(r);
    });
    return groups.map(function (g) {
      var got = 0, total = 0;
      var trs = g.items.map(function (r) {
        var e = r.e, m = r.m, pct = (!m.absent && m.marks !== null) ? m.marks / e.totalMarks * 100 : null;
        if (pct !== null) { got += m.marks; total += e.totalMarks; }
        var scan = d.paperScans.filter(function (x) { return x.examId === e.id && x.studentId === m.studentId && x.pages && x.pages.length && !x.revoked; })[0];
        return '<tr><td>' + h((d.map.subjects[e.subjectId] || {}).name || '-') + '</td>' +
          '<td class="num">' + (m.absent ? U.badge('Absent', 'absent') : m.marks === null ? '-' : m.marks + ' / ' + e.totalMarks) + '</td>' +
          '<td class="num">' + (pct === null ? '-' : F.pct(pct)) + '</td>' +
          '<td>' + (pct === null ? '-' : U.badge('Grade ' + D.gradeFor(pct, d.gradingScale), pct >= ctx.settings.passPercent ? 'present' : 'absent')) + '</td>' +
          '<td><span class="row" style="flex-wrap:wrap;gap:6px">' +
          (scan ? '<button type="button" class="btn btn-secondary btn-sm" data-paper="' + h(scan.id) + '" title="View, print or download the checked paper">View paper</button>' : '<span class="small muted">No paper uploaded</span>') +
          '<button type="button" class="btn btn-secondary btn-sm" data-question="' + h(e.id) + '" title="View, print or download the question paper">Question paper</button>' +
          '</span></td></tr>';
      }).join('');
      var gpct = total ? got / total * 100 : null;
      return '<section class="card"><div class="card-head"><h3>' + h(g.name) + '</h3>' +
        '<span class="small muted">' + h(TYPE_LABELS[g.type] || g.type) + ' | ' + F.date(g.date) +
        (gpct === null ? '' : ' | Total ' + got + ' / ' + total + ' (' + F.pct(gpct) + ', grade ' + D.gradeFor(gpct, d.gradingScale) + ')') + '</span></div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Subject</th><th class="num">Marks</th><th class="num">Percent</th><th>Grade</th><th>Paper</th></tr></thead><tbody>' + trs + '</tbody></table></div></section>';
    }).join('');
  }
  function renderResults() {
    var html = selected.map(function (c) {
      var inner = resultsHtmlFor(c);
      if (!isAll) return inner;
      return childHeading(c) + (inner ||
        '<section class="card">' + U.empty('results', 'No published results yet for ' + c.name, 'Results will appear here once the school publishes them.') + '</section>');
    }).join('');
    document.getElementById('content').innerHTML = head(who() + ' | Published results only') +
      (html || '<section class="card">' + U.empty('results', 'No published results yet', 'Results and monthly tests will appear here once the school publishes them.') + '</section>');
    wireTabs();
    /* download one image file from a data URL */
    function downloadImage(url, name) {
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
    }
    function fileBase(text) {
      return String(text || 'paper').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'paper';
    }
    function printImages(title, sub, urls) {
      U.print(U.docHeader(ctx.settings, title, sub) + urls.map(function (u, i) {
        return '<div class="' + (i ? 'pb' : '') + '"><p class="muted">Page ' + (i + 1) + ' of ' + urls.length +
          '</p><img src="' + u + '" style="width:100%"></div>';
      }).join(''), title);
    }
    /* question paper block for an exam: image + print/download, or graceful note */
    function questionHtml(exam) {
      if (!exam.questionImage) {
        return '<div><h4 style="margin:8px 0 4px">Question paper</h4>' +
          '<p class="small muted">Question paper not uploaded for this exam.</p></div>';
      }
      return '<div><div class="row-between" style="flex-wrap:wrap"><h4 style="margin:8px 0 4px">Question paper</h4>' +
        '<span class="row" style="flex-wrap:wrap;gap:6px">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-q-print title="Print the question paper">Print</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-q-download title="Download the question paper image">Download</button>' +
        '</span></div>' +
        '<img class="paper-img" alt="Question paper" src="' + exam.questionImage +
        '" style="width:100%;border:1px solid var(--border);border-radius:8px"></div>';
    }
    function wireQuestion(exam, subjectName) {
      var pb = document.querySelector('[data-q-print]'), db = document.querySelector('[data-q-download]');
      if (pb) pb.addEventListener('click', function () {
        printImages(exam.name + ' question paper', subjectName + ' | ' + F.date(exam.date), [exam.questionImage]);
      });
      if (db) db.addEventListener('click', function () {
        downloadImage(exam.questionImage, fileBase(exam.name + '-' + subjectName + '-question-paper') + '.jpg');
      });
    }

    document.getElementById('content').addEventListener('click', async function (ev) {
      var qBtn = ev.target.closest('[data-question]');
      if (qBtn) {
        var exam = d.map.exams[qBtn.dataset.question];
        if (!exam) return;
        var subj = (d.map.subjects[exam.subjectId] || {}).name || '-';
        U.modal({
          title: exam.name + ' question paper', size: 'wide',
          body: '<div class="stack"><div class="small muted">' + h(subj) + ' | ' + F.date(exam.date) + '</div>' +
            questionHtml(exam) + '</div>',
          actions: [{ label: 'Close', variant: 'primary', value: true }]
        });
        wireQuestion(exam, subj);
        return;
      }
      var btn = ev.target.closest('[data-paper]'); if (!btn) return;
      var scan = d.map.paperScans[btn.dataset.paper];
      /* privacy: the scan must belong to an enrollment this login may see
         (any allowed child, so All-children papers open too) */
      if (!scan || allowedEnrollIds.indexOf(scan.studentId) < 0) return;
      var det = await ED.papers.details(scan), pages = await ED.papers.pagesOf(scan);
      if (!det) return;
      var body = '<div class="stack"><div class="small muted">' + h(det.student.name) + ' | ' + h(det.subject) + ' | ' + h(det.exam.name) + ' | ' + F.date(det.exam.date) + '</div>' +
        '<div>' + (det.absent ? U.badge('Absent', 'absent') : det.marks === null ? 'Marks not entered' :
          '<b>' + det.marks + ' / ' + det.exam.totalMarks + '</b> ' + U.badge(F.pct(det.pct) + ' | Grade ' + det.grade, det.pct >= ctx.settings.passPercent ? 'present' : 'absent')) + '</div>' +
        (scan.remark ? '<div class="callout"><span><b>Teacher remark:</b> ' + h(scan.remark) + '</span></div>' : '') +
        (pages.length
          ? '<div class="row-between" style="flex-wrap:wrap"><h4 style="margin:8px 0 4px">Checked paper</h4>' +
            '<span class="row" style="flex-wrap:wrap;gap:6px">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-p-print title="Print the checked paper">Print</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-p-download title="Download the checked paper image(s)">Download</button>' +
            '</span></div>' +
            pages.map(function (u, i) {
              return '<div><div class="small muted">Page ' + (i + 1) + ' of ' + pages.length + '</div><img class="paper-img" alt="Paper page ' + (i + 1) + '" src="' + u + '" style="width:100%;border:1px solid var(--border);border-radius:8px"></div>';
            }).join('')
          : U.empty('inbox', 'No pictures were added', 'The school has not uploaded the paper pages.')) +
        questionHtml(det.exam) + '</div>';
      U.modal({ title: det.exam.name + ' paper', body: body, size: 'wide', actions: [{ label: 'Close', variant: 'primary', value: true }] });
      var pp = document.querySelector('[data-p-print]'), pd = document.querySelector('[data-p-download]');
      if (pp) pp.addEventListener('click', function () {
        printImages(det.exam.name + ' checked paper',
          det.student.name + ' | ' + det.subject + ' | ' + F.date(det.exam.date), pages);
      });
      if (pd) pd.addEventListener('click', function () {
        pages.forEach(function (u, i) {
          setTimeout(function () {
            downloadImage(u, fileBase(det.student.name + '-' + det.exam.name + '-' + det.subject) +
              (pages.length > 1 ? '-page-' + (i + 1) : '') + '.jpg');
          }, i * 350);
        });
      });
      wireQuestion(det.exam, det.subject);
    });
  }

  /* ================= Analytics / progress ================= */
  /* campus filter (analytics, All mode): only when children span campuses,
     and only values that are one of the children's campuses */
  var childCampuses = [];
  children.forEach(function (c) {
    var cp = campusOf(c);
    if (cp && !childCampuses.some(function (x) { return x.id === cp.id; })) childCampuses.push(cp);
  });
  var campusFilter = isAll && childCampuses.some(function (cp) { return cp.id === params.get('campus'); })
    ? params.get('campus') : '';
  function campusFilterHtml() {
    if (role !== 'parent' || childCampuses.length < 2) return '';
    return '<div class="field"><label for="campus-sel">Campus</label>' +
      '<select class="select" id="campus-sel"><option value="">All campuses</option>' +
      childCampuses.map(function (cp) {
        return '<option value="' + h(cp.id) + '"' + (cp.id === campusFilter ? ' selected' : '') + '>' + h(cp.name) + '</option>';
      }).join('') + '</select></div>';
  }
  function progressBar(label, pct, valueText) {
    var w = pct === null ? 0 : Math.max(0, Math.min(100, pct));
    return '<div><div class="row-between"><span class="small muted">' + h(label) + '</span>' +
      '<span class="small">' + h(valueText) + '</span></div>' +
      '<div class="progress" role="img" aria-label="' + h(label + ': ' + valueText) + '"><i style="width:' + w + '%"></i></div></div>';
  }

  function renderAnalyticsAll() {
    var C = ED.charts, pctFmt = function (v) { return Math.round(v) + '%'; };
    var moneyFmt = function (v) {
      return v >= 1000 ? 'Rs ' + Math.round(v / 100) / 10 + 'k' : 'Rs ' + Math.round(v);
    };
    var list = campusFilter ? children.filter(function (c) { return c.campusId === campusFilter; }) : children;
    var stats = list.map(function (c) {
      var att = attDailyFor(c);
      return { child: c, attPct: D.attPct(att), attDays: att.length, result: resultOverallFor(c), fees: feeStatsFor(c) };
    });
    var avg = function (vals) {
      var ok = vals.filter(function (v) { return v !== null; });
      return ok.length ? ok.reduce(function (a, v) { return a + v; }, 0) / ok.length : null;
    };
    var avgAtt = avg(stats.map(function (s) { return s.attPct; }));
    var avgRes = avg(stats.map(function (s) { return s.result.pct; }));
    var totalPending = stats.reduce(function (a, s) { return a + s.fees.pending; }, 0);
    var totalOverdue = stats.reduce(function (a, s) { return a + s.fees.overdue; }, 0);
    var campusName = campusFilter ? (d.map.campuses[campusFilter] || {}).name : '';

    var cards = stats.map(function (s) {
      var c = s.child, campus = campusOf(c);
      var feePct = s.fees.total ? s.fees.paid / s.fees.total * 100 : null;
      return '<section class="card card-pad stack">' +
        '<div class="row-between" style="flex-wrap:wrap"><div><h3 style="margin:0">' + h(c.name) + '</h3>' +
        '<div class="small muted">' + h(childSub(c)) + '</div></div>' +
        '<span class="row" style="flex-wrap:wrap">' +
        (s.fees.overdue ? U.badge('Overdue ' + F.currency(s.fees.overdue), 'absent') : '') +
        (campus ? U.badge(campus.name, 'primary') : '') + '</span></div>' +
        progressBar('Attendance', s.attPct, s.attPct === null ? 'No days yet' : F.pct(s.attPct) + ' of ' + s.attDays + ' days') +
        progressBar('Overall result', s.result.pct, s.result.pct === null ? 'No published exams' :
          F.pct(s.result.pct) + ' | Grade ' + D.gradeFor(s.result.pct, d.gradingScale)) +
        progressBar('Fees paid', feePct, F.currency(s.fees.paid) + ' paid | ' + F.currency(s.fees.pending) + ' pending') +
        '<div class="row" style="flex-wrap:wrap;gap:8px">' +
        '<a class="btn btn-secondary btn-sm" href="analytics.html?child=' + encodeURIComponent(personKey(c)) + '">Full analytics</a>' +
        '<a class="btn btn-secondary btn-sm" href="attendance.html?child=' + encodeURIComponent(personKey(c)) + '">Attendance</a>' +
        '<a class="btn btn-secondary btn-sm" href="fees.html?child=' + encodeURIComponent(personKey(c)) + '">Fees</a>' +
        '</div></section>';
    }).join('');

    document.getElementById('content').innerHTML =
      head('Comparing ' + list.length + (list.length === 1 ? ' child' : ' children') +
        (campusName ? ' | ' + campusName + ' campus' : '') + ' | Published results only', campusFilterHtml()) +
      '<section class="grid-stats">' +
      U.stat('Children', list.length, campusName ? campusName + ' campus' : 'All campuses') +
      U.stat('Average attendance', avgAtt === null ? '-' : F.pct(avgAtt), 'This batch',
        avgAtt === null ? '' : (avgAtt >= ctx.settings.attendanceThreshold ? 'good' : 'bad')) +
      U.stat('Average result', avgRes === null ? '-' : F.pct(avgRes), 'Published exams',
        avgRes === null ? '' : (avgRes >= ctx.settings.passPercent ? 'good' : 'bad')) +
      U.stat('Fees pending', F.currency(totalPending),
        totalOverdue ? F.currency(totalOverdue) + ' overdue' : (totalPending ? 'Please clear at the office' : 'All clear'),
        totalPending ? 'bad' : 'good') +
      '</section>' +
      '<div class="grid-2">' + cards + '</div>' +
      '<section class="card chart-card chart"><h3>Attendance vs overall result</h3>' +
        C.bar({ labels: stats.map(function (s) { return s.child.name; }),
          series: [
            { name: 'Attendance', color: 'var(--c2)', values: stats.map(function (s) { return s.attPct || 0; }) },
            { name: 'Overall result', color: 'var(--c6)', values: stats.map(function (s) { return s.result.pct || 0; }) }],
          max: 100, fmt: pctFmt, label: 'Attendance and overall result by child', empty: 'No data yet' }) + '</section>' +
      '<section class="card chart-card chart"><h3>Fees paid vs pending</h3>' +
        C.bar({ labels: stats.map(function (s) { return s.child.name; }),
          series: [
            { name: 'Paid', color: 'var(--c2)', values: stats.map(function (s) { return s.fees.paid; }) },
            { name: 'Pending', color: 'var(--c4)', values: stats.map(function (s) { return s.fees.pending; }) }],
          fmt: moneyFmt, label: 'Fees paid and pending by child', empty: 'No fee invoices yet' }) + '</section>';
    wireTabs();
  }

  function renderAnalytics() {
    if (isAll) return renderAnalyticsAll();
    var C = ED.charts, pctFmt = function (v) { return Math.round(v) + '%'; };
    /* published exams only, and only this child's enrollments */
    var rows = resultRowsFor(child)
      .filter(function (r) { return !r.m.absent && r.m.marks !== null; })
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

    /* subject-wise performance across published exams (exam subjects) */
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

    /* daily attendance: this batch, same records as the calendar */
    var att = attDailyFor(child);
    var attPct = D.attPct(att);
    var byMonth = {};
    att.forEach(function (a) { (byMonth[F.monthKey(a.date)] = byMonth[F.monthKey(a.date)] || []).push(a); });
    var months = Object.keys(byMonth).sort().slice(-6);
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var monthShort = function (ym) { return MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(2, 4); };

    var fees = feeStatsFor(child);
    var trend = groups.length >= 2
      ? C.line({ labels: groups.map(shortExam), series: [{ name: 'Result', values: groups.map(function (g) { return g.pct; }) }],
          max: 100, min: 0, fmt: pctFmt, label: 'Published exam percentage over time', empty: 'No published results yet' })
      : C.bar({ labels: groups.map(shortExam), series: [{ name: 'Result', values: groups.map(function (g) { return g.pct; }) }],
          max: 100, fmt: pctFmt, label: 'Published exam percentage', empty: 'No published results yet' });

    document.getElementById('content').innerHTML = head(who() + ' | Published results only', campusFilterHtml()) +
      '<section class="grid-stats">' +
      U.stat('Overall result', overall === null ? '-' : F.pct(overall),
        groups.length ? groups.length + ' published exam' + (groups.length === 1 ? '' : 's') : 'No published exams yet',
        overall === null ? '' : (overall >= ctx.settings.passPercent ? 'good' : 'bad')) +
      U.stat('Grade', overall === null ? '-' : D.gradeFor(overall, d.gradingScale), 'Across published exams') +
      U.stat('Best subject', bestSub ? h(bestSub) : '-',
        bestSub ? F.pct(bySub[bestSub].got / bySub[bestSub].total * 100) + ' average' : 'No published results yet') +
      U.stat('Attendance', attPct === null ? '-' : F.pct(attPct), att.length + ' days this batch',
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
            { label: 'Present', value: attCount(att, 'P'), color: 'var(--c2)' },
            { label: 'Absent', value: attCount(att, 'A'), color: 'var(--c4)' },
            { label: 'Late', value: attCount(att, 'L'), color: 'var(--c3)' },
            { label: 'Leave', value: attCount(att, 'LV'), color: 'var(--c5)' }],
            center: attPct === null ? '-' : F.pct(attPct), centerSub: 'attendance',
            label: 'Attendance breakdown', empty: 'No attendance yet this batch' }) + '</section>' +
      '</div>' +
      '<div class="grid-2">' +
        '<section class="card chart-card chart"><h3>Monthly attendance</h3>' +
          C.bar({ labels: months.map(monthShort), series: [{ name: 'Attendance', color: 'var(--c5)',
            values: months.map(function (m) { var p = D.attPct(byMonth[m]); return p === null ? 0 : p; }) }],
            max: 100, fmt: pctFmt, label: 'Monthly attendance', empty: 'No attendance yet this batch' }) +
          '<p class="small muted" style="margin-top:8px">Present and Late days count as attended; Leave days are left out of the percentage.</p></section>' +
        '<section class="card chart-card chart"><h3>Fees paid vs pending</h3>' +
          C.donut({ items: [
            { label: 'Paid', value: fees.paid, color: 'var(--c2)' },
            { label: 'Pending', value: fees.pending, color: 'var(--c4)' }],
            center: F.currency(fees.pending), centerSub: 'pending', fmt: F.currency,
            label: 'Fees paid and pending', empty: 'No fee invoices yet' }) +
          (fees.overdue ? '<p style="margin-top:8px">' + U.badge('Overdue ' + F.currency(fees.overdue), 'absent') + '</p>' : '') +
          '</section>' +
      '</div>';
    wireTabs();
  }

  /* ================= Fees ================= */
  function feesHtmlFor(c) {
    var fees = feeStatsFor(c);
    var invRows = fees.invs.map(function (i) {
      var st = D.invoiceStatus(i);
      return '<tr><td>' + F.monthLabel(i.month) + '<div class="cell-sub">' +
        h((i.items || []).map(function (x) { return x.head; }).join(', ')) + '</div></td>' +
        '<td class="num">' + F.currency(i.total) + '</td><td class="num">' + F.currency(i.paid) + '</td>' +
        '<td class="num">' + F.currency(D.invoiceBalance(i)) + '</td>' +
        '<td>' + U.badge(st === 'paid' ? 'Paid' : st === 'partial' ? 'Partial' : 'Unpaid', st === 'paid' ? 'present' : st === 'partial' ? 'late' : 'absent') +
        (isOverdue(i) ? ' ' + U.badge('Overdue', 'absent') : '') +
        '<div class="cell-sub">Due ' + F.date(i.dueDate) + '</div></td></tr>';
    }).join('');
    var payRows = fees.pays.map(function (p) {
      return '<tr><td>' + F.date(p.date) + '</td><td>' + h(p.receiptNo || '-') + '</td><td>' + h(p.method || '-') + '</td>' +
        '<td>' + h(p.receivedBy || '-') + '</td><td class="num">' + F.currency(p.amount) + '</td></tr>';
    }).join('');
    return '<section class="card"><div class="card-head"><h3>Invoices</h3>' +
      '<span class="small muted">Billed ' + F.currency(fees.total) + ' | Paid ' + F.currency(fees.paid) +
      ' | Pending ' + F.currency(fees.pending) + '</span></div>' +
      (invRows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Month</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody>' + invRows + '</tbody></table></div>'
        : U.empty('fees', 'No invoices yet', 'Fee invoices will appear here.')) + '</section>' +
      '<section class="card"><div class="card-head"><h3>Payments</h3></div>' +
      (payRows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Receipt</th><th>Method</th><th>Received by</th><th class="num">Amount</th></tr></thead><tbody>' + payRows + '</tbody></table></div>'
        : U.empty('fees', 'No payments yet', '')) + '</section>';
  }
  function renderFees() {
    var all = selected.map(feeStatsFor);
    var total = all.reduce(function (a, f) { return a + f.total; }, 0);
    var paid = all.reduce(function (a, f) { return a + f.paid; }, 0);
    var pending = all.reduce(function (a, f) { return a + f.pending; }, 0);
    var overdue = all.reduce(function (a, f) { return a + f.overdue; }, 0);
    var invCount = all.reduce(function (a, f) { return a + f.invs.length; }, 0);
    var body = selected.map(function (c, i) {
      if (!isAll) return feesHtmlFor(c);
      return childHeading(c, all[i].overdue ? U.badge('Overdue ' + F.currency(all[i].overdue), 'absent') :
        (all[i].pending ? U.badge('Pending ' + F.currency(all[i].pending), 'late') : U.badge('All clear', 'present'))) +
        feesHtmlFor(c);
    }).join('');
    document.getElementById('content').innerHTML = head(who()) +
      '<section class="grid-stats">' + U.stat('Total billed', F.currency(total), invCount + ' invoices') +
      U.stat('Paid', F.currency(paid), '', 'good') +
      U.stat('Pending', F.currency(pending),
        overdue ? F.currency(overdue) + ' overdue' : (pending ? 'Please clear at the office' : 'All clear'),
        pending ? 'bad' : 'good') + '</section>' + body;
    wireTabs();
  }

  /* ================= Announcements ================= */
  function newsFor(list) {
    return d.announcements.filter(function (a) {
      return a.audience === 'all' || list.some(function (c) {
        return a.audience === c.classId || a.audience === c.campusId;
      });
    }).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
  }
  function renderAnnouncements() {
    var list = newsFor(selected);
    var html = list.map(function (a) {
      var label = a.audience === 'all' ? 'Everyone' : d.map.classes[a.audience] ? 'Class ' + F.className(d.map.classes[a.audience])
        : d.map.campuses[a.audience] ? d.map.campuses[a.audience].name + ' campus' : 'School';
      return '<article class="card announce"><div class="row-between"><h3>' + h(a.title) + '</h3>' + U.badge(label, 'primary') + '</div>' +
        '<p>' + h(a.body) + '</p><div class="small muted">' + h(a.createdByName || '') + ' | ' + F.date(a.createdAt) + '</div></article>';
    }).join('');
    document.getElementById('content').innerHTML =
      head(role === 'parent' ? (isAll ? 'Notices for all your children' : 'Notices for ' + child.name) : who()) +
      (html || '<section class="card">' + U.empty('announce', 'No announcements', 'School notices will appear here.') + '</section>');
    wireTabs();
  }

  ({ attendance: renderAttendance, results: renderResults, analytics: renderAnalytics, fees: renderFees,
     announcements: renderAnnouncements }[page] || renderAnnouncements)();
})();
