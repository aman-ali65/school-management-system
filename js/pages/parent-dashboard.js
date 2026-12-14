(async function () {
  var session = await ED.shell.init({ role: 'parent', active: 'dashboard' });
  if (!session) return;
  var F = ED.fmt, U = ED.ui, h = F.esc, D = ED.data;
  var ctx = await D.context(session);
  var d = await D.load(['students', 'classes', 'campuses', 'attendance', 'feeInvoices', 'announcements']);
  var rows = d.students.filter(function (s) { return session.cnic && F.digits(s.fatherCnic) === F.digits(session.cnic); });
  /* one card per child: the current-batch enrollment when there is one */
  var byPerson = {};
  rows.forEach(function (s) {
    var k = s.personId || s.id, old = byPerson[k];
    if (!old || (s.sessionId === ctx.activeId && old.sessionId !== ctx.activeId)) byPerson[k] = s;
  });
  var children = Object.keys(byPerson).map(function (k) { return byPerson[k]; })
    .sort(function (a, b) { return a.name.localeCompare(b.name); });

  if (!children.length) {
    document.getElementById('content').innerHTML = U.pageHead('Dashboard', '') +
      '<section class="card">' + U.empty('students', 'No children linked to this CNIC', 'Ask the school office to check the father CNIC on your child\'s record.') + '</section>';
    return;
  }
  var cards = children.map(function (s) {
    var cls = d.map.classes[s.classId], campus = d.map.campuses[s.campusId];
    var attPct = D.attPct(d.attendance.filter(function (a) { return a.studentId === s.id; }));
    var pending = d.feeInvoices.filter(function (i) { return i.studentId === s.id; })
      .reduce(function (a, i) { return a + D.invoiceBalance(i); }, 0);
    return '<section class="card card-pad stack">' +
      '<div class="row-between"><div><h3 style="margin:0">' + h(s.name) + '</h3>' +
      '<div class="small muted">Class ' + h(cls ? F.className(cls) : '-') + ' | Roll no ' + h(s.rollNo || '-') + '</div></div>' +
      (campus ? U.badge(campus.name, 'primary') : '') + '</div>' +
      '<div class="row" style="flex-wrap:wrap;gap:16px">' +
      '<div><div class="stat-label">Attendance</div><div class="stat-value">' + (attPct === null ? '-' : F.pct(attPct)) + '</div></div>' +
      '<div><div class="stat-label">Fees pending</div><div class="stat-value' + (pending ? ' bad' : ' good') + '">' + F.currency(pending) + '</div></div>' +
      '<div><div class="stat-label">Batch</div><div class="stat-value">' + h(F.batchName(s.sessionId)) + '</div></div>' +
      '</div><div class="row" style="flex-wrap:wrap;gap:8px">' +
      (ctx.can('results', 'view') ? '<a class="btn btn-secondary btn-sm" href="results.html?child=' + encodeURIComponent(s.personId || s.id) + '">Results and papers</a>' : '') +
      (ctx.can('attendance', 'view') ? '<a class="btn btn-secondary btn-sm" href="attendance.html?child=' + encodeURIComponent(s.personId || s.id) + '">Attendance</a>' : '') +
      (ctx.can('analytics', 'view') ? '<a class="btn btn-secondary btn-sm" href="analytics.html?child=' + encodeURIComponent(s.personId || s.id) + '">Analytics</a>' : '') +
      (ctx.can('fees', 'view') ? '<a class="btn btn-secondary btn-sm" href="fees.html?child=' + encodeURIComponent(s.personId || s.id) + '">Fees</a>' : '') +
      '</div></section>';
  }).join('');
  var classIds = children.map(function (s) { return s.classId; });
  var news = d.announcements.filter(function (a) { return a.audience === 'all' || classIds.indexOf(a.audience) >= 0; })
    .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); }).slice(0, 4);
  var newsRows = news.map(function (a) {
    return '<li class="list-item"><div><div class="list-title">' + h(a.title) + '</div><div class="list-sub">' + h(a.body) + '</div></div></li>';
  }).join('');

  document.getElementById('content').innerHTML =
    U.pageHead(F.greeting() + ', ' + session.name, 'Progress of your ' + (children.length === 1 ? 'child' : children.length + ' children') + ', across all campuses.') +
    '<div class="grid-2">' + cards + '</div>' +
    '<section class="card"><div class="card-head"><h3>Announcements</h3></div>' +
    (newsRows ? '<ul class="list">' + newsRows + '</ul>' : U.empty('announce', 'No announcements', 'School notices will appear here.')) +
    '</section>' +
    '<section class="card card-pad"><div class="row" style="flex-wrap:wrap;gap:8px">' +
    (ctx.can('attendance', 'view') ? '<a class="btn btn-secondary" href="attendance.html">Attendance</a>' : '') +
    (ctx.can('results', 'view') ? '<a class="btn btn-secondary" href="results.html">Results and papers</a>' : '') +
    (ctx.can('analytics', 'view') ? '<a class="btn btn-secondary" href="analytics.html">Analytics</a>' : '') +
    (ctx.can('fees', 'view') ? '<a class="btn btn-secondary" href="fees.html">Fees</a>' : '') +
    (ctx.can('announcements', 'view') ? '<a class="btn btn-secondary" href="announcements.html">Announcements</a>' : '') +
    '</div></section>';
})();
