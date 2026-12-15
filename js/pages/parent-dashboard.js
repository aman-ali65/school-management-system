(async function () {
  var session = await ED.shell.init({ role: 'parent', active: 'dashboard' });
  if (!session) return;
  var F = ED.fmt, U = ED.ui, h = F.esc, D = ED.data;
  var ctx = await D.context(session);
  var d = await D.load(['students', 'classes', 'campuses', 'attendance', 'feeInvoices', 'announcements']);
  var rows = d.students.filter(function (s) { return session.cnic && F.digits(s.fatherCnic) === F.digits(session.cnic); });
  function personKey(s) { return s.personId || s.id; }
  /* one card per child: the current-batch enrollment when there is one */
  var byPerson = {};
  rows.forEach(function (s) {
    var k = personKey(s), old = byPerson[k];
    if (!old || (s.sessionId === ctx.activeId && old.sessionId !== ctx.activeId)) byPerson[k] = s;
  });
  var children = Object.keys(byPerson).map(function (k) { return byPerson[k]; })
    .sort(function (a, b) { return a.name.localeCompare(b.name); });

  if (!children.length) {
    document.getElementById('content').innerHTML = U.pageHead('Dashboard', '') +
      '<section class="card">' + U.empty('students', 'No children linked to this CNIC', 'Ask the school office to check the father CNIC on your child\'s record.') + '</section>';
    return;
  }

  /* Daily attendance only: collapse any legacy subject-wise rows for the same
     day to one record, so the percentage counts days, not lessons. */
  function dailyAttendance(records) {
    var byDate = {}, days = [];
    records.forEach(function (a) {
      if (!byDate[a.date]) { byDate[a.date] = { date: a.date, statuses: [] }; days.push(byDate[a.date]); }
      byDate[a.date].statuses.push(a.status);
    });
    days.forEach(function (day) {
      var n = function (code) { return day.statuses.filter(function (s) { return s === code; }).length; };
      var attended = n('P') + n('L');
      day.status = attended && attended >= n('A') ? (n('L') ? 'L' : 'P')
        : n('A') ? 'A' : n('LV') ? 'LV' : day.statuses[0];
      delete day.statuses;
    });
    return days;
  }
  /* pending/overdue across every enrollment of the child, not just this batch */
  function feesFor(s) {
    var ids = rows.filter(function (x) { return personKey(x) === personKey(s); })
      .map(function (x) { return x.id; });
    var invs = d.feeInvoices.filter(function (i) { return ids.indexOf(i.studentId) >= 0; });
    var overdueInvs = invs.filter(function (i) {
      return i.dueDate && i.dueDate < F.today() && D.invoiceBalance(i) > 0;
    });
    return {
      pending: invs.reduce(function (a, i) { return a + D.invoiceBalance(i); }, 0),
      overdue: overdueInvs.reduce(function (a, i) { return a + D.invoiceBalance(i); }, 0),
      overdueCount: overdueInvs.length
    };
  }
  var childFees = children.map(feesFor);
  var totalPending = childFees.reduce(function (a, f) { return a + f.pending; }, 0);
  var totalOverdue = childFees.reduce(function (a, f) { return a + f.overdue; }, 0);
  var totalOverdueCount = childFees.reduce(function (a, f) { return a + f.overdueCount; }, 0);
  var allQuery = children.length > 1 ? '?child=all' : '';

  /* ---- fee pending alert (top of the dashboard) ---- */
  var feeAlert;
  if (totalPending > 0) {
    var feeRows = children.map(function (s, i) {
      var f = childFees[i];
      if (!f.pending) return '';
      return '<li class="list-item"><div><div class="list-title">' + h(s.name) + '</div>' +
        '<div class="list-sub">' + (f.overdue
          ? F.currency(f.overdue) + ' overdue on ' + f.overdueCount + (f.overdueCount === 1 ? ' invoice' : ' invoices')
          : 'Not overdue yet') + '</div></div>' +
        '<span class="row" style="flex-wrap:wrap">' +
        (f.overdue ? U.badge('Overdue', 'absent') : '') +
        '<b>' + F.currency(f.pending) + '</b>' +
        (ctx.can('fees', 'view')
          ? '<a class="btn btn-secondary btn-sm" href="fees.html?child=' + encodeURIComponent(personKey(s)) + '">Fees</a>' : '') +
        '</span></li>';
    }).join('');
    feeAlert = '<section class="card card-pad stack" aria-label="Fees pending">' +
      '<div class="row-between" style="flex-wrap:wrap"><div>' +
      '<div class="stat-label">Fees pending</div>' +
      '<div class="stat-value bad">' + F.currency(totalPending) + '</div>' +
      '<div class="stat-sub">Please clear at the school office.</div></div>' +
      '<span class="row" style="flex-wrap:wrap">' +
      (totalOverdue ? U.badge('Overdue ' + F.currency(totalOverdue) + ' | ' + totalOverdueCount +
        (totalOverdueCount === 1 ? ' invoice' : ' invoices'), 'absent') : '') +
      (ctx.can('fees', 'view') ? '<a class="btn btn-secondary btn-sm" href="fees.html' + allQuery + '">View fees</a>' : '') +
      '</span></div>' +
      '<ul class="list">' + feeRows + '</ul>' +
      '</section>';
  } else {
    feeAlert = '<div class="callout good"><span><b>Fees all clear.</b> No pending balance for your ' +
      (children.length === 1 ? 'child' : 'children') + '.</span></div>';
  }

  /* ---- announcements: right after the fee alert, before the children grid,
     as a direct child of .content so it keeps the standard card spacing ---- */
  var classIds = children.map(function (s) { return s.classId; });
  var campusIds = children.map(function (s) { return s.campusId; });
  var news = d.announcements.filter(function (a) {
    return a.audience === 'all' || classIds.indexOf(a.audience) >= 0 || campusIds.indexOf(a.audience) >= 0;
  }).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); }).slice(0, 4);
  var newsRows = news.map(function (a) {
    var label = a.audience === 'all' ? 'Everyone' : d.map.classes[a.audience]
      ? 'Class ' + F.className(d.map.classes[a.audience])
      : d.map.campuses[a.audience] ? d.map.campuses[a.audience].name + ' campus' : 'School';
    return '<li class="list-item"><div><div class="list-title">' + h(a.title) + '</div>' +
      '<div class="list-sub">' + h(a.body) + '</div>' +
      '<div class="list-sub">' + h(a.createdByName || '') + (a.createdByName ? ' | ' : '') + F.date(a.createdAt) + '</div></div>' +
      U.badge(label, 'primary') + '</li>';
  }).join('');
  var announcements = '<section class="card"><div class="card-head"><h3>Announcements</h3>' +
    (ctx.can('announcements', 'view') ? '<a class="btn btn-secondary btn-sm" href="announcements.html' + allQuery + '">View all</a>' : '') +
    '</div>' +
    (newsRows ? '<ul class="list" style="padding:0 var(--s4) var(--s2)">' + newsRows + '</ul>'
      : U.empty('announce', 'No announcements', 'School notices will appear here.')) +
    '</section>';

  /* ---- children cards: the whole card opens the child's detail page
     (stretched link), the buttons stay clickable above it ---- */
  var cards = children.map(function (s, i) {
    var cls = d.map.classes[s.classId], campus = d.map.campuses[s.campusId];
    var attPct = D.attPct(dailyAttendance(d.attendance.filter(function (a) { return a.studentId === s.id; })));
    var f = childFees[i], key = encodeURIComponent(personKey(s));
    var detail = ctx.can('analytics', 'view') ? 'analytics.html?child=' + key
      : ctx.can('attendance', 'view') ? 'attendance.html?child=' + key
      : ctx.can('results', 'view') ? 'results.html?child=' + key
      : ctx.can('fees', 'view') ? 'fees.html?child=' + key : '';
    return '<section class="card card-pad stack" style="position:relative' + (detail ? ';cursor:pointer' : '') + '">' +
      (detail ? '<a href="' + detail + '" aria-label="View ' + h(s.name) + ' details" ' +
        'style="position:absolute;inset:0;border-radius:inherit"></a>' : '') +
      '<div class="row-between"><div><h3 style="margin:0">' + h(s.name) + '</h3>' +
       '<div class="small muted">Class ' + h(cls ? F.className(cls) : '-') + ' | Roll no ' + h(s.rollNo || '-') + (cls && cls.startTime ? ' | ' + h(cls.startTime) + (cls.endTime ? ' - ' + h(cls.endTime) : '') : '') + '</div></div>' +
      '<span class="row" style="flex-wrap:wrap">' +
      (f.overdue ? U.badge('Fees overdue', 'absent') : '') +
      (campus ? U.badge(campus.name, 'primary') : '') + '</span></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:16px">' +
      '<div><div class="stat-label">Attendance</div><div class="stat-value">' + (attPct === null ? '-' : F.pct(attPct)) + '</div></div>' +
      '<div><div class="stat-label">Fees pending</div><div class="stat-value' + (f.pending ? ' bad' : ' good') + '">' + F.currency(f.pending) + '</div></div>' +
      '<div><div class="stat-label">Batch</div><div class="stat-value">' + h(F.batchName(s.sessionId)) + '</div></div>' +
      '</div><div class="row" style="flex-wrap:wrap;gap:8px;position:relative;z-index:1">' +
      (ctx.can('results', 'view') ? '<a class="btn btn-secondary btn-sm" href="results.html?child=' + key + '">Results and papers</a>' : '') +
      (ctx.can('attendance', 'view') ? '<a class="btn btn-secondary btn-sm" href="attendance.html?child=' + key + '">Attendance</a>' : '') +
      (ctx.can('analytics', 'view') ? '<a class="btn btn-secondary btn-sm" href="analytics.html?child=' + key + '">Analytics</a>' : '') +
      (ctx.can('fees', 'view') ? '<a class="btn btn-secondary btn-sm" href="fees.html?child=' + key + '">Fees</a>' : '') +
      '</div></section>';
  }).join('');

  document.getElementById('content').innerHTML =
    U.pageHead(F.greeting() + ', ' + session.name, 'Progress of your ' + (children.length === 1 ? 'child' : children.length + ' children') + ', across all campuses.') +
    feeAlert +
    announcements +
    '<div class="grid-2">' + cards + '</div>' +
    '<section class="card card-pad"><div class="row" style="flex-wrap:wrap;gap:8px">' +
    (ctx.can('attendance', 'view') ? '<a class="btn btn-secondary" href="attendance.html' + allQuery + '">Attendance</a>' : '') +
    (ctx.can('results', 'view') ? '<a class="btn btn-secondary" href="results.html' + allQuery + '">Results and papers</a>' : '') +
    (ctx.can('analytics', 'view') ? '<a class="btn btn-secondary" href="analytics.html' + allQuery + '">Analytics</a>' : '') +
    (ctx.can('fees', 'view') ? '<a class="btn btn-secondary" href="fees.html' + allQuery + '">Fees</a>' : '') +
    (ctx.can('announcements', 'view') ? '<a class="btn btn-secondary" href="announcements.html' + allQuery + '">Announcements</a>' : '') +
    '</div></section>';
})();
