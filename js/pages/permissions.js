(async function () {
  var session = await ED.shell.init({ role: 'admin', active: 'permissions' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, h = F.esc, A = ED.audit, D = ED.data;
  if (session.role !== 'superadmin') {
    U.toast('Only the super admin can change permissions.', 'info');
    location.replace('dashboard.html');
    return;
  }
  var d = await D.load(['rolePermissions', 'users', 'campuses']);
  var ROLES = ['admin', 'teacher', 'student', 'parent'];
  var ACTIONS = ['view', 'create', 'edit', 'delete'];
  var byKey = {};
  d.rolePermissions.forEach(function (r) { byKey[r.role + '|' + r.module] = r; });

  function cell(role, module, action) {
    var row = byKey[role + '|' + module];
    var on = row && row[action];
    return '<td class="num"><label class="check"><input type="checkbox" data-perm="' + role + '|' + module + '|' + action + '"' +
      (on ? ' checked' : '') + ' aria-label="' + h(D.ROLE_LABELS[role] + ' can ' + action + ' ' + module) + '"></label></td>';
  }
  var matrix = ROLES.map(function (role) {
    var rows = D.MODULES.map(function (m) {
      return '<tr><td class="td-title" data-label="Module">' + h(m[1]) + '</td>' +
        ACTIONS.map(function (a) { return cell(role, m[0], a); }).join('') + '</tr>';
    }).join('');
    return '<section class="card"><div class="card-head"><h3>' + h(D.ROLE_LABELS[role]) + '</h3>' +
      U.badge(role === 'admin' ? 'Campus admins' : role === 'teacher' ? 'Own classes' : 'Own data only') + '</div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Module</th>' +
      ACTIONS.map(function (a) { return '<th class="num">' + a[0].toUpperCase() + a.slice(1) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows + '</tbody></table></div></section>';
  }).join('');

  var admins = d.users.filter(function (u) { return u.role === 'admin'; });
  var assignRows = admins.map(function (u) {
    var boxes = d.campuses.map(function (c) {
      var on = (u.campusIds || []).indexOf(c.id) >= 0;
      return '<label class="check"><input type="checkbox" data-campus-user="' + h(u.id) + '" value="' + h(c.id) + '"' +
        (on ? ' checked' : '') + '><span>' + h(c.name) + '</span></label>';
    }).join(' ');
    return '<li class="list-item"><div><div class="list-title">' + h(u.name) + '</div>' +
      '<div class="list-sub">' + h(u.email || '') + '</div>' +
      '<div class="row" style="flex-wrap:wrap;gap:12px;margin-top:6px">' + boxes + '</div></div></li>';
  }).join('');

  document.getElementById('content').innerHTML =
    U.pageHead('Permissions', 'The super admin decides what each role can see and change. Changes save at once and apply to menus and pages. The super admin always has full access.') +
    '<section class="card"><div class="card-head"><h3>Admin campus assignment</h3></div>' +
    (assignRows ? '<ul class="list">' + assignRows + '</ul>' : U.empty('teachers', 'No campus admins yet', '')) + '</section>' +
    matrix;

  document.getElementById('content').addEventListener('change', async function (e) {
    var perm = e.target.closest('[data-perm]');
    if (perm) {
      var parts = perm.dataset.perm.split('|'), role = parts[0], module = parts[1], action = parts[2];
      var row = byKey[role + '|' + module];
      var patch = {}; patch[action] = perm.checked;
      if (row) { await S.update('rolePermissions', row.id, patch); row[action] = perm.checked; }
      else {
        row = await S.insert('rolePermissions', Object.assign({ role: role, module: module, view: false, create: false, edit: false, delete: false }, patch));
        byKey[role + '|' + module] = row;
      }
      A.log('update', 'permissions', D.ROLE_LABELS[role] + ' ' + action + ' on ' + module + ' set to ' + (perm.checked ? 'allowed' : 'blocked'));
      U.toast('Permission saved', 'success');
      return;
    }
    var box = e.target.closest('[data-campus-user]');
    if (box) {
      var uid = box.dataset.campusUser;
      var ids = Array.prototype.slice.call(document.querySelectorAll('[data-campus-user="' + uid + '"]:checked')).map(function (x) { return x.value; });
      var user = d.users.filter(function (u) { return u.id === uid; })[0];
      await S.update('users', uid, { campusIds: ids });
      if (user) user.campusIds = ids;
      var names = ids.map(function (id) { var c = d.campuses.filter(function (x) { return x.id === id; })[0]; return c ? c.name : id; });
      A.log('update', 'permissions', 'Admin ' + (user ? user.name : uid) + ' assigned campuses: ' + (names.join(', ') || 'none'));
      U.toast('Campus assignment saved', 'success');
    }
  });
})();
