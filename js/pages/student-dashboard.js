(async function () {
  var session = await ED.shell.init({ role: 'student', active: 'dashboard' });
  if (!session) return;
  var F = ED.fmt, U = ED.ui, h = F.esc, D = ED.data;
  var ctx = await D.context(session);
  var d = await D.load(['students', 'classes', 'campuses', 'attendance', 'feeInvoices', 'announcements']);
  var mine = d.students.filter(function (s) { return session.personId && (s.personId || s.id) === session.personId; })
    .sort(function (a, b) { return (b.sessionId === ctx.activeId) - (a.sessionId === ctx.activeId); });
  var cur = mine[0];
  if (!cur) {
    document.getElementById('content').innerHTML = U.pageHead('Dashboard', '') +
      '<section class="card">' + U.empty('students', 'No student record linked', 'Ask the school office to link your login to your student record.') + '</section>';
    return;
  }
  var cls = d.map.classes[cur.classId], campus = d.map.campuses[cur.campusId];
  /* Daily attendance only: collapse any legacy subject-wise rows for the same
     day to one record, so the percentage counts days, not lessons. */
  var byDate = {}, att = [];
  d.attendance.filter(function (a) { return a.studentId === cur.id; }).forEach(function (a) {
    if (!byDate[a.date]) { byDate[a.date] = { date: a.date, statuses: [] }; att.push(byDate[a.date]); }
    byDate[a.date].statuses.push(a.status);
  });
  att.forEach(function (day) {
    var n = function (code) { return day.statuses.filter(function (s) { return s === code; }).length; };
    var attended = n('P') + n('L');
    day.status = attended && attended >= n('A') ? (n('L') ? 'L' : 'P')
      : n('A') ? 'A' : n('LV') ? 'LV' : day.statuses[0];
    delete day.statuses;
  });
  var attPct = D.attPct(att);
  var pending = d.feeInvoices.filter(function (i) { return i.studentId === cur.id; })
    .reduce(function (a, i) { return a + D.invoiceBalance(i); }, 0);
  var news = d.announcements.filter(function (a) {
    return a.audience === 'all' || a.audience === cur.classId || a.audience === cur.campusId;
  })
    .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); }).slice(0, 4);
  var newsRows = news.map(function (a) {
    var label = a.audience === 'all' ? 'Everyone' : a.audience === cur.classId
      ? 'Class ' + (cls ? F.className(cls) : '') : campus ? campus.name + ' campus' : 'School';
    return '<li class="list-item"><div><div class="list-title">' + h(a.title) + '</div>' +
      '<div class="list-sub">' + h(a.body) + '</div>' +
      '<div class="list-sub">' + h(a.createdByName || '') + (a.createdByName ? ' | ' : '') + F.date(a.createdAt) + '</div></div>' +
      U.badge(label, 'primary') + '</li>';
  }).join('');

  document.getElementById('content').innerHTML =
    U.pageHead(F.greeting() + ', ' + cur.name.split(' ')[0], F.date(F.today()) + (campus ? ' | ' + campus.name + ' campus' : '')) +
    '<section class="grid-stats">' +
      U.stat('Class', cls ? h(F.className(cls)) : '-', 'Roll no ' + h(cur.rollNo || '-') + (cls && cls.startTime ? ' | ' + cls.startTime + (cls.endTime ? ' - ' + cls.endTime : '') : '')) +
      U.stat('Campus', campus ? h(campus.name) : '-', 'Batch ' + h(F.batchName(cur.sessionId))) +
      U.stat('Attendance', attPct === null ? '-' : F.pct(attPct), 'This batch', attPct === null ? '' : (attPct >= ctx.settings.attendanceThreshold ? 'good' : 'bad')) +
      U.stat('Fees pending', F.currency(pending), pending ? 'Please clear at the office' : 'All clear', pending ? 'bad' : 'good') +
    '</section>' +
    '<section class="card"><div class="card-head"><h3>Announcements</h3>' +
    (ctx.can('announcements', 'view') ? '<a class="btn btn-secondary btn-sm" href="announcements.html">View all</a>' : '') +
    '</div><div class="card-body">' +
    (newsRows ? '<ul class="list">' + newsRows + '</ul>' : U.empty('announce', 'No announcements', 'Notices for your class will appear here.')) +
    '</div></section>' +
    '<section class="card card-pad"><div class="row" style="flex-wrap:wrap;gap:8px">' +
    (ctx.can('attendance', 'view') ? '<a class="btn btn-secondary" href="attendance.html">My attendance</a>' : '') +
    (ctx.can('results', 'view') ? '<a class="btn btn-secondary" href="results.html">My results and papers</a>' : '') +
    (ctx.can('analytics', 'view') ? '<a class="btn btn-secondary" href="analytics.html">My analytics</a>' : '') +
    (ctx.can('fees', 'view') ? '<a class="btn btn-secondary" href="fees.html">My fees</a>' : '') +
    '</div></section>';
})();
