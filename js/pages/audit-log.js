(async function () {
  var session = await ED.shell.init({ role: 'admin', active: 'audit-log' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, h = F.esc;
  var settings = await ED.data.settings();
  var ctx = await ED.data.context(session);
  var log = (await S.getAll('auditLog')).sort(function (a, b) { return b.at.localeCompare(a.at); });
  function uniq(key) {
    return log.map(function (x) { return x[key]; }).filter(Boolean)
      .filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
  }
  var entities = uniq('entity'), users = uniq('userName'), actions = uniq('action');
  document.getElementById('content').innerHTML =
    U.pageHead('Audit log', 'Who changed what and when. Students, teachers, classes, fees, results, settings, promotion, permissions, fingerprint marks and portal accounts are all recorded here.',
      U.btn('Print', { id: 'print', icon: 'results' }) + U.btn('Export CSV', { id: 'csv' })) +
    '<div class="filters card card-pad">' +
      '<div class="field"><label for="l-e">Area</label><select class="select" id="l-e"><option value="">All areas</option>' +
        entities.map(function (e) { return '<option>' + h(e) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="l-u">User</label><select class="select" id="l-u"><option value="">All users</option>' +
        users.map(function (e) { return '<option>' + h(e) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="l-a">Action</label><select class="select" id="l-a"><option value="">All actions</option>' +
        actions.map(function (e) { return '<option>' + h(e) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="l-c">Campus</label><select class="select" id="l-c"><option value="">All campuses</option>' +
        ctx.allCampuses.map(function (c) { return '<option value="' + h(c.id) + '"' + (ctx.selectedCampusId === c.id ? ' selected' : '') + '>' + h(c.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="l-from">From</label><input class="input" type="date" id="l-from"></div>' +
      '<div class="field"><label for="l-to">To</label><input class="input" type="date" id="l-to" value="' + F.today() + '"></div>' +
    '</div><section class="card" style="margin-top:var(--s3)" id="tbl"></section>';
  function rows() {
    var e = document.getElementById('l-e').value, u = document.getElementById('l-u').value,
        a = document.getElementById('l-a').value,
        from = document.getElementById('l-from').value, to = document.getElementById('l-to').value,
        camp = document.getElementById('l-c').value;
    return log.filter(function (x) {
      var day = String(x.at || '').slice(0, 10);
      return (!e || x.entity === e) && (!u || x.userName === u) && (!a || x.action === a) && (!camp || x.campusId === camp) &&
        (!from || day >= from) && (!to || day <= to);
    });
  }
  var tbl = U.table(document.getElementById('tbl'), {
    rows: rows(), pageSize: 15, search: function (r) { return r.summary + ' ' + r.userName + ' ' + r.entity + ' ' + r.action; }, searchPlaceholder: 'Search the log',
    columns: [
      { key: 'at', label: 'When', render: function (r) { return F.date(r.at) + '<div class="cell-sub">' + F.time(r.at) + '</div>'; } },
      { key: 'userName', label: 'User', render: function (r) { return h(r.userName) + '<div class="cell-sub">' + h(ED.data.ROLE_LABELS[r.role] || r.role || '') + '</div>'; } },
      { key: 'action', label: 'Action', render: function (r) { return U.badge(r.action); } },
      { key: 'entity', label: 'Area', render: function (r) { return U.badge(r.entity, 'primary'); } },
      { key: 'summary', label: 'What happened' }
    ],
    empty: { icon: 'audit', title: 'Nothing recorded yet', message: 'Changes you make will be listed here. Try widening the filters.' }
  });
  ['l-e', 'l-u', 'l-a', 'l-c', 'l-from', 'l-to'].forEach(function (id) {
    document.getElementById(id).addEventListener('change', function () { tbl.setRows(rows()); });
  });
  document.getElementById('csv').addEventListener('click', function () {
    U.download('audit-log.csv', U.toCSV([['when', 'user', 'role', 'action', 'area', 'summary']]
      .concat(rows().map(function (r) { return [r.at, r.userName, r.role, r.action, r.entity, r.summary]; }))), 'text/csv');
  });
  document.getElementById('print').addEventListener('click', function () {
    var r = rows();
    U.print(U.docHeader(settings, 'Audit log', r.length + ' entries | ' + F.date(F.today())) +
      '<table><thead><tr><th>When</th><th>User</th><th>Action</th><th>Area</th><th>What happened</th></tr></thead><tbody>' +
      r.map(function (x) {
        return '<tr><td>' + F.date(x.at) + ' ' + F.time(x.at) + '</td><td>' + h(x.userName) + '</td><td>' +
          h(x.action) + '</td><td>' + h(x.entity) + '</td><td>' + h(x.summary) + '</td></tr>';
      }).join('') + '</tbody></table>', 'Audit log');
  });
})();
