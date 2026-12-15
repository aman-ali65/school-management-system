(async function () {
  var session = await ED.shell.init({ role: 'admin', active: 'dashboard' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, I = ED.icons, h = F.esc, D = ED.data;
  var today = F.today(), month = F.monthKey(today);

  var d = await D.load(['students', 'teachers', 'classes', 'attendance', 'holidays', 'feeInvoices', 'feePayments', 'expenses', 'exams', 'auditLog']);
  var settings = await D.settings();
  var ctx = await D.context(session);
  var stuCampus = {}; d.students.forEach(function (x) { stuCampus[x.id] = x.campusId || (d.map.classes[x.classId] || {}).campusId || ''; });
  var todayPayments = d.feePayments.filter(function (x) {
    var cid = stuCampus[x.studentId];
    return x.date === today && ctx.allowedCampusIds.indexOf(cid) >= 0 &&
      (ctx.selectedCampusId === 'all' || cid === ctx.selectedCampusId);
  });
  var collectedToday = todayPayments.reduce(function (a, x) { return a + x.amount; }, 0);
  var cur = settings.activeSessionId, sel = ctx.selectedCampusId;
  var inCamp = function (cid) { return sel === 'all' || cid === sel; };
  var classCampus = {}; d.classes.forEach(function (c) { classCampus[c.id] = c.campusId || ''; });
  var curClasses = d.classes.filter(function (c) { return c.sessionId === cur && inCamp(c.campusId); });
  var students = d.students.filter(function (s) { return s.status === 'active' && s.sessionId === cur && inCamp(stuCampus[s.id]); });
  var att = d.attendance.filter(function (a) { return a.date === today && inCamp(classCampus[a.classId]); });
  var attPct = D.attPct(att);
  var collected = d.feePayments.filter(function (p) { return F.monthKey(p.date) === month && inCamp(stuCampus[p.studentId]); }).reduce(function (a, p) { return a + p.amount; }, 0);
  var pending = d.feeInvoices.filter(function (i) { return inCamp(stuCampus[i.studentId]); }).reduce(function (a, i) { return a + D.invoiceBalance(i); }, 0);
  var spent = d.expenses.filter(function (e) { return F.monthKey(e.date) === month && inCamp(e.campusId || ''); }).reduce(function (a, e) { return a + e.amount; }, 0);
  var awaiting = d.exams.filter(function (e) { return (e.status === 'extracted' || e.status === 'verified') && inCamp(e.campusId || classCampus[e.classId]); });
  var cname = {}; d.classes.forEach(function (c) { cname[c.id] = F.className(c); });
  var tname = {}; d.teachers.forEach(function (t) { tname[t.id] = t.name; });
  var noClass = D.isSunday(today) || d.holidays.some(function (x) { return x.date === today; });

  /* daily attendance: one pending item per class with no records today */
  var attByClass = {}; att.forEach(function (a) { (attByClass[a.classId] = attByClass[a.classId] || []).push(a); });
  var pending = noClass ? [] : D.pendingClasses(today, curClasses, att, d.holidays);
  var doneCount = curClasses.length - pending.length;

  var classRows = curClasses.map(function (c) {
    var recs = attByClass[c.id] || [], n = { P: 0, A: 0, L: 0, LV: 0 };
    recs.forEach(function (a) { n[a.status] = (n[a.status] || 0) + 1; });
    var chip = noClass ? U.badge('Holiday')
      : recs.length ? U.badge('Marked' + (recs[0].markedByName ? ': ' + recs[0].markedByName.split(' ')[0] : ''), 'present') + ' ' +
          U.badge('P ' + n.P, 'present') + ' ' + U.badge('A ' + n.A, 'absent') + ' ' + U.badge('L ' + n.L, 'late') + ' ' + U.badge('LV ' + n.LV, 'leave')
      : U.badge('Attendance pending', 'late');
    return '<li class="list-item"><div><div class="list-title">Class ' + h(F.className(c)) + (sel === 'all' && c.campusId ? ' <span class="small muted">' + h(ctx.campusName(c.campusId)) + '</span>' : '') + '</div><div class="list-sub">Class teacher: ' + h(tname[c.classTeacherId] || 'Not assigned') + '</div>' +
      '<div class="subj-chips" style="margin-top:6px">' + chip + '</div></div>' +
      '<a class="btn btn-secondary btn-sm" href="attendance.html?class=' + c.id + '">' + (!noClass && !recs.length ? 'Mark' : 'Open') + '</a></li>';
  }).join('');

  /* prominent campus banner: who you are and which campus(es) you cover */
  var myCampuses = ctx.campuses.map(function (c) { return c.name; });
  var banner = ctx.isSuper
    ? 'Super Admin — all campuses' + (sel === 'all' ? '' : ' (viewing ' + ctx.campusName(sel) + ')')
    : 'You are Admin of ' + (myCampuses.join(', ') || 'your campus') +
      (myCampuses.length > 1 && sel !== 'all' ? ' (viewing ' + ctx.campusName(sel) + ')' : '');
  var examRows = awaiting.map(function (e) {
    return '<li class="list-item"><div><div class="list-title">' + h(e.name) + ' | ' + h(cname[e.classId]) + '</div><div class="list-sub">' + (e.status === 'extracted' ? 'Waiting for teacher verification' : 'Verified, ready to publish') + '</div></div>' +
      '<a class="btn btn-secondary btn-sm" href="results.html#exam=' + e.id + '">Open</a></li>';
  }).join('');
  var activity = d.auditLog.slice().sort(function (a, b) { return b.at.localeCompare(a.at); }).slice(0, 8).map(function (a) {
    return '<li class="list-item"><div><div class="list-title">' + h(a.summary) + '</div><div class="list-sub">' + h(a.userName) + ' | ' + F.date(a.at) + ' ' + F.time(a.at) + '</div></div>' + U.badge(a.entity) + '</li>';
  }).join('');

  var QA = [['Add student', 'students', 'students.html?add=1'], ['Mark attendance', 'attendance', 'attendance.html'], ['Receive fee', 'fees', 'fees.html'], ['New announcement', 'announce', 'announcements.html?new=1'], ['New expense', 'expenses', 'expenses.html?add=1'], ['Open analytics', 'analytics', 'analytics.html']];

  document.getElementById('content').innerHTML =
    U.pageHead(F.greeting() + ', ' + session.name, F.date(today) + ' | ' + settings.schoolName + ' | ' + (sel === 'all' ? 'All campuses' : ctx.campusName(sel)) + ' | Batch ' + F.batchName(cur)) +
    '<div class="callout" style="margin-bottom:var(--s3)">' + I.svg('school', 18) + '<span><b>' + h(banner) + '</b></span></div>' +
    '<section class="grid-stats">' +
      U.stat('Students', students.length, 'Active students', '', 'students.html') +
      U.stat('Teachers', d.teachers.filter(function (t) { return t.status === 'active' && inCamp(t.campusId); }).length, 'Active teachers', '', 'teachers.html') +
      U.stat('Attendance today', attPct === null ? '-' : F.pct(attPct), noClass ? 'Holiday today' : doneCount + ' of ' + curClasses.length + ' classes marked', attPct === null ? '' : (attPct >= settings.attendanceThreshold ? 'good' : 'bad'), 'attendance-reports.html') +
      U.stat('Pending verification', awaiting.length, 'Exams needing action', awaiting.length ? 'bad' : 'good', 'results.html') +
      U.stat('Fees collected', F.currency(collected), 'This month', 'good', 'fees.html') +
      U.stat('Collected today', F.currency(collectedToday), todayPayments.length + ' receipt(s) today', 'good', 'fees.html#daily') +
      U.stat('Fees pending', F.currency(pending), 'All unpaid balances', pending ? 'bad' : 'good', 'fees.html') +
      U.stat('Expenses', F.currency(spent), 'This month', '', 'expenses.html') +
      U.stat('Classes', curClasses.length, 'Batch ' + F.batchName(cur), '', 'classes.html') +
    '</section>' +
    '<section class="card card-pad" id="money-card"></section>' +
    '<div class="grid-2">' +
      '<section class="card"><div class="card-head"><h3>Attendance today</h3></div><div class="card-body">' + (classRows ? '<ul class="list">' + classRows + '</ul>' : U.empty('classes', 'No classes yet', 'Create a class to start.')) + '</div></section>' +
      '<section class="card"><div class="card-head"><h3>Quick actions</h3></div><div class="card-body"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">' +
        QA.map(function (q) { return '<a class="btn btn-secondary" href="' + q[2] + '">' + I.svg(q[1], 16) + q[0] + '</a>'; }).join('') + '</div></div></section>' +
    '</div>' +
    '<div class="grid-2">' +
      '<section class="card"><div class="card-head"><h3>Results needing action</h3></div><div class="card-body">' + (examRows ? '<ul class="list">' + examRows + '</ul>' : U.empty('results', 'All results are up to date', '')) + '</div></section>' +
      '<section class="card"><div class="card-head"><h3>Recent activity</h3><a href="audit-log.html" class="small">View all</a></div><div class="card-body">' + (activity ? '<ul class="list">' + activity + '</ul>' : U.empty('history', 'No activity yet', '')) + '</div></section>' +
    '</div>';
  ED.money.load().then(function (m) { ED.money.dashCard(document.getElementById('money-card'), m); });
})();
