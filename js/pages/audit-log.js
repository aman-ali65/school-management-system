(async function () {
  var session = await ED.shell.init({ role: 'admin', active: 'audit-log' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, h = F.esc;
  var settings = await ED.data.settings();
  var ctx = await ED.data.context(session);
  var rawLog = (await S.getAll('auditLog')).sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });

  /* Campus for an entry: explicit campusName/campusId when present (newer
     entries), otherwise derive it from a campus name mentioned in the
     summary text (older entries, e.g. "... (Main Campus, batch ...)").
     Longest campus name first so "Main Campus North" wins over "Main". */
  var campusesByNameLength = (ctx.allCampuses || []).slice()
    .sort(function (a, b) { return String(b.name || '').length - String(a.name || '').length; });
  function campusOf(x) {
    if (x.campusName) return { id: x.campusId || '', name: x.campusName };
    if (x.campusId && ctx.campusName(x.campusId)) return { id: x.campusId, name: ctx.campusName(x.campusId) };
    var summary = String(x.summary || '').toLowerCase();
    for (var i = 0; i < campusesByNameLength.length; i++) {
      var c = campusesByNameLength[i];
      if (c.name && summary.indexOf(String(c.name).toLowerCase()) >= 0) return { id: c.id, name: c.name };
    }
    return { id: x.campusId || '', name: '' };
  }
  var log = rawLog.map(function (x) {
    var camp = campusOf(x);
    return Object.assign({}, x, { _campusId: camp.id, _campusName: camp.name });
  });

  function uniq(key) {
    return log.map(function (x) { return x[key]; }).filter(Boolean)
      .filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
  }
  var entities = uniq('entity'), users = uniq('userName'), actions = uniq('action');

  /* local calendar day of an entry (at is an ISO timestamp) */
  function dayOf(at) {
    var d = new Date(at);
    if (isNaN(d.getTime())) return String(at || '').slice(0, 10);
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function roleLabel(r) {
    if (r.role) return ED.data.ROLE_LABELS[r.role] || r.role;
    return r.userName === 'Registration form' ? 'Public form' : 'System';
  }
  var ROLE_BADGE = { superadmin: 'primary', admin: 'leave', teacher: 'present', student: 'late', parent: '' };
  function actionBadge(action) {
    var a = String(action || '').toLowerCase();
    var cls = a.indexOf('delete') >= 0 || a.indexOf('remove') >= 0 ? 'absent'
      : a.indexOf('create') >= 0 || a.indexOf('add') >= 0 ? 'present'
      : a.indexOf('update') >= 0 || a.indexOf('edit') >= 0 ? 'late'
      : 'primary';
    return U.badge(action || '-', cls);
  }

  document.getElementById('content').innerHTML =
    U.pageHead('Audit log', 'Who changed what and when. Students, teachers, classes, fees, results, settings, promotion, permissions, fingerprint marks and portal accounts are all recorded here.',
      U.btn('Print', { id: 'print', icon: 'results' }) + U.btn('Export CSV', { id: 'csv' })) +
    '<section class="grid-stats" id="l-stats" style="margin-bottom:var(--s3)"></section>' +
    '<div class="filters card card-pad">' +
      '<div class="field"><label for="l-q">Search</label><input class="input" type="search" id="l-q" placeholder="Search summary, user or area" autocomplete="off"></div>' +
      '<div class="field"><label for="l-e">Area</label><select class="select" id="l-e"><option value="">All areas</option>' +
        entities.map(function (e) { return '<option>' + h(e) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="l-u">User</label><select class="select" id="l-u"><option value="">All users</option>' +
        users.map(function (e) { return '<option>' + h(e) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="l-a">Action</label><select class="select" id="l-a"><option value="">All actions</option>' +
        actions.map(function (e) { return '<option>' + h(e) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="l-c">Campus</label><select class="select" id="l-c"><option value="">All campuses</option>' +
        ctx.allCampuses.map(function (c) { return '<option value="' + h(c.id) + '">' + h(c.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="l-from">From</label><input class="input" type="date" id="l-from"></div>' +
      '<div class="field"><label for="l-to">To</label><input class="input" type="date" id="l-to" value="' + F.today() + '"></div>' +
    '</div><section class="card" style="margin-top:var(--s3)" id="tbl"></section>';

  function rows() {
    var q = document.getElementById('l-q').value.trim().toLowerCase(),
        e = document.getElementById('l-e').value, u = document.getElementById('l-u').value,
        a = document.getElementById('l-a').value,
        from = document.getElementById('l-from').value, to = document.getElementById('l-to').value,
        camp = document.getElementById('l-c').value;
    return log.filter(function (x) {
      var day = dayOf(x.at);
      var hay = [x.summary, x.userName, x.entity, x.action, roleLabel(x), x._campusName].join(' ').toLowerCase();
      return (!q || hay.indexOf(q) >= 0) &&
        (!e || x.entity === e) && (!u || x.userName === u) && (!a || x.action === a) &&
        (!camp || x._campusId === camp) &&
        (!from || day >= from) && (!to || day <= to);
    });
  }

  /* Summary cards follow the current search/filters. */
  function paintStats(r) {
    var today = F.today(), weekFrom = F.addDays(today, -6);
    var todayCount = 0, weekCount = 0, deletes = 0, seen = {}, uniqueUsers = 0;
    r.forEach(function (x) {
      var day = dayOf(x.at);
      if (day === today) todayCount++;
      if (day >= weekFrom && day <= today) weekCount++;
      if (/delete|remove/i.test(String(x.action || ''))) deletes++;
      var who = x.userId || x.userName;
      if (who && !seen[who]) { seen[who] = 1; uniqueUsers++; }
    });
    document.getElementById('l-stats').innerHTML =
      U.stat('Actions today', todayCount, F.date(today)) +
      U.stat('This week', weekCount, 'Last 7 days') +
      U.stat('Unique users', uniqueUsers, r.length + (r.length === 1 ? ' entry' : ' entries') + ' shown') +
      U.stat('Deletes', deletes, 'In this selection', deletes ? 'bad' : 'good');
  }

  var tbl = U.table(document.getElementById('tbl'), {
    rows: rows(), pageSize: 15,
    columns: [
      { key: 'at', label: 'When', render: function (r) { return F.date(r.at) + '<div class="cell-sub">' + F.time(r.at) + '</div>'; } },
      { key: 'userName', label: 'User', render: function (r) {
          return '<div class="cell-main">' + U.avatar(r.userName || '?') + '<div><div>' + h(r.userName || 'System') +
            '</div><div class="cell-sub">' + U.badge(roleLabel(r), ROLE_BADGE[r.role] || '') + '</div></div></div>';
        } },
      { key: '_campusName', label: 'Campus', render: function (r) {
          return r._campusName ? U.badge(r._campusName, 'leave') : '<span class="muted">-</span>';
        } },
      { key: 'action', label: 'Action', render: function (r) { return actionBadge(r.action); } },
      { key: 'entity', label: 'Area', render: function (r) { return U.badge(r.entity, 'primary'); } },
      { key: 'summary', label: 'What happened' }
    ],
    empty: { icon: 'audit', title: 'Nothing recorded yet', message: 'Changes you make will be listed here. Try widening the filters.' }
  });
  function repaint() { var r = rows(); paintStats(r); tbl.setRows(r); }
  paintStats(rows());
  ['l-e', 'l-u', 'l-a', 'l-c', 'l-from', 'l-to'].forEach(function (id) {
    document.getElementById(id).addEventListener('change', repaint);
  });
  document.getElementById('l-q').addEventListener('input', repaint);

  document.getElementById('csv').addEventListener('click', function () {
    U.download('audit-log.csv', U.toCSV([['when', 'user', 'role', 'campus', 'action', 'area', 'summary']]
      .concat(rows().map(function (r) { return [r.at, r.userName, roleLabel(r), r._campusName, r.action, r.entity, r.summary]; }))), 'text/csv');
  });
  document.getElementById('print').addEventListener('click', function () {
    var r = rows();
    U.print(U.docHeader(settings, 'Audit log', r.length + ' entries | ' + F.date(F.today())) +
      '<table><thead><tr><th>When</th><th>User</th><th>Role</th><th>Campus</th><th>Action</th><th>Area</th><th>What happened</th></tr></thead><tbody>' +
      r.map(function (x) {
        return '<tr><td>' + F.date(x.at) + ' ' + F.time(x.at) + '</td><td>' + h(x.userName) + '</td><td>' +
          h(roleLabel(x)) + '</td><td>' + h(x._campusName || '-') + '</td><td>' + h(x.action) + '</td><td>' +
          h(x.entity) + '</td><td>' + h(x.summary) + '</td></tr>';
      }).join('') + '</tbody></table>', 'Audit log');
  });
})();
