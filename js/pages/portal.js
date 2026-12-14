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

  var TITLES = { attendance: 'Attendance', results: 'Results', fees: 'Fees', announcements: 'Announcements', assignments: 'Assignments' };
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
  var ATT = { P: ['Present', 'present'], A: ['Absent', 'absent'], L: ['Late', 'late'], LV: ['Leave', ''] };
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
    document.getElementById('content').innerHTML = head(who()) +
      '<section class="grid-stats">' +
      U.stat('Attendance', pct === null ? '-' : F.pct(pct), 'This batch', pct === null ? '' : (pct >= ctx.settings.attendanceThreshold ? 'good' : 'bad')) +
      U.stat('Present', count('P'), 'lessons') + U.stat('Absent', count('A'), 'lessons', count('A') ? 'bad' : 'good') +
      U.stat('Late / Leave', count('L') + ' / ' + count('LV'), 'lessons') + '</section>' +
      '<section class="card"><div class="card-head"><h3>Subject-wise</h3></div>' +
      (subjRows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Subject</th><th class="num">Lessons</th><th class="num">Attended</th><th class="num">Absent</th><th class="num">Attendance</th></tr></thead><tbody>' + subjRows + '</tbody></table></div>'
        : U.empty('attendance', 'No attendance yet', 'Attendance will appear here once teachers start marking it.')) + '</section>' +
      '<section class="card"><div class="card-head"><h3>Recent records</h3></div>' +
      (recent ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Subject</th><th>Status</th></tr></thead><tbody>' + recent + '</tbody></table></div>'
        : U.empty('attendance', 'No records', '')) + '</section>';
    wireTabs();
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

  /* ================= Assignments (student) =================
     There is no homework collection yet: "assignments" links teachers to
     class+subject. Show the student's subjects/teachers plus class notices. */
  function renderAssignments() {
    var mine = d.assignments.filter(function (a) { return a.classId === child.classId; });
    var rows = mine.map(function (a) {
      return '<tr><td>' + h((d.map.subjects[a.subjectId] || {}).name || '-') + '</td><td>' +
        h((d.map.teachers[a.teacherId] || {}).name || '-') + '</td></tr>';
    }).join('');
    var news = newsFor(child).slice(0, 5).map(function (a) {
      return '<li class="list-item"><div><div class="list-title">' + h(a.title) + '</div><div class="list-sub">' + h(a.body) + '</div></div></li>';
    }).join('');
    document.getElementById('content').innerHTML = head(who()) +
      '<section class="card"><div class="card-head"><h3>My subjects and teachers</h3></div>' +
      (rows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Subject</th><th>Teacher</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : U.empty('assignments', 'No subjects assigned yet', '')) + '</section>' +
      '<section class="card"><div class="card-head"><h3>Class notices</h3></div>' +
      (news ? '<ul class="list">' + news + '</ul>' : U.empty('announce', 'No notices', 'Homework and class notices from your teachers will appear here.')) + '</section>' +
      '<p class="small muted">Homework posts will appear here when your teachers add them.</p>';
    wireTabs();
  }

  ({ attendance: renderAttendance, results: renderResults, fees: renderFees,
     announcements: renderAnnouncements, assignments: renderAssignments }[page] || renderAnnouncements)();
})();
