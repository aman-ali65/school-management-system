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

  function actionLabel(action) { return action[0].toUpperCase() + action.slice(1); }
  function cell(role, module, action) {
    var row = byKey[role + '|' + module.id];
    var on = row && row[action];
    var tip = actionLabel(action) + ' \u2014 ' + D.ROLE_LABELS[role] + ' \u2014 ' + module.label;
    return '<td title="' + h(tip) + '"><label class="check" title="' + h(tip) + '"><input type="checkbox" title="' + h(tip) + '" data-perm="' + role + '|' + module.id + '|' + action + '"' +
      (on ? ' checked' : '') + ' aria-label="' + h(tip) + '"></label></td>';
  }
  var matrix = ROLES.map(function (role) {
    var rows = D.MODULES.map(function (m) {
      return '<tr><td class="td-title" data-label="Module" title="' + h(m[1] + ' \u2014 ' + D.ROLE_LABELS[role]) + '">' + h(m[1]) + '</td>' +
        ACTIONS.map(function (a) { return cell(role, { id: m[0], label: m[1] }, a); }).join('') + '</tr>';
    }).join('');
    return '<section class="card"><div class="card-head"><h3 title="' + h('Permissions \u2014 ' + D.ROLE_LABELS[role]) + '">' + h(D.ROLE_LABELS[role]) + '</h3>' +
      U.badge(role === 'admin' ? 'Campus admins' : role === 'teacher' ? 'Own classes' : 'Own data only') + '</div>' +
      '<div class="table-wrap"><table class="table perm-matrix"><thead><tr><th title="' + h('Module \u2014 ' + D.ROLE_LABELS[role]) + '">Module</th>' +
      ACTIONS.map(function (a) { return '<th title="' + h(actionLabel(a) + ' \u2014 ' + D.ROLE_LABELS[role]) + '">' + actionLabel(a) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows + '</tbody></table></div></section>';
  }).join('');

  var admins = d.users.filter(function (u) { return u.role === 'admin'; });
  function assignedText(n) {
    if (!n) return 'No campuses assigned';
    return n + ' of ' + d.campuses.length + (d.campuses.length === 1 ? ' campus' : ' campuses') + ' assigned';
  }
  function pillStyle(on) {
    return 'gap:8px;padding:6px 12px 6px 8px;border:1px solid ' + (on ? 'var(--primary)' : 'var(--border)') +
      ';border-radius:var(--radius-pill);background:' + (on ? 'var(--primary-soft)' : 'var(--bg-hover)') +
      ';cursor:pointer;font-size:13px;max-width:100%';
  }
  var assignRows = admins.map(function (u) {
    var assigned = (u.campusIds || []).filter(function (id) {
      return d.campuses.some(function (c) { return c.id === id; });
    }).length;
    var boxes = d.campuses.map(function (c) {
      var on = (u.campusIds || []).indexOf(c.id) >= 0;
      return '<label class="row" data-campus-pill style="' + pillStyle(on) + '">' +
        '<span class="switch"><input type="checkbox" data-campus-user="' + h(u.id) + '" value="' + h(c.id) + '"' +
        (on ? ' checked' : '') + ' aria-label="' + h('Assign ' + u.name + ' to ' + c.name) + '"><span></span></span>' +
        '<span style="overflow-wrap:anywhere">' + h(c.name) + '</span></label>';
    }).join('');
    return '<li class="list-item" data-admin-row="' + h(u.id) + '" style="align-items:flex-start;flex-wrap:wrap;gap:12px 20px;padding:14px 0">' +
      '<div class="row" style="align-items:flex-start;gap:12px;flex:1 1 240px;min-width:min(260px,100%)">' + U.avatar(u.name) +
      '<div style="min-width:0">' +
      '<div class="row" style="flex-wrap:wrap;gap:8px"><span class="list-title" style="font-weight:500;overflow-wrap:anywhere">' + h(u.name) + '</span>' +
      U.badge('Admin', 'primary') + (u.status === 'inactive' ? U.badge('Inactive') : '') + '</div>' +
      '<div class="list-sub" style="overflow-wrap:anywhere">' + h(u.email || 'No email') + '</div>' +
      '<div class="list-sub" style="margin-top:4px"><span data-assigned-count' + (assigned ? '' : ' style="color:var(--danger)"') + '>' +
      h(assignedText(assigned)) + '</span> <span class="badge badge-present" data-saved hidden>Saved</span></div>' +
      '</div></div>' +
      '<div class="chip-row" style="flex:2 1 320px;min-width:min(320px,100%)">' + boxes + '</div></li>';
  }).join('');

  document.getElementById('content').innerHTML =
    U.pageHead('Permissions', 'The super admin decides what each role can see and change. Changes save at once and apply to menus and pages. The super admin always has full access.') +
    '<section class="card"><div class="card-head" style="align-items:flex-start;flex-wrap:wrap"><div>' +
    '<h3>Admin campus assignment</h3>' +
    '<p class="muted small" style="margin-top:2px">Choose which campuses each campus admin can access. Changes save immediately.</p></div>' +
    U.badge(admins.length + (admins.length === 1 ? ' admin' : ' admins'), 'primary') + '</div>' +
    '<div class="card-body" style="padding-top:0">' +
    (assignRows ? '<ul class="list">' + assignRows + '</ul>' : U.empty('teachers', 'No campus admins yet', 'Create an admin user first, then assign their campuses here.')) +
    '</div></section>' +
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
      var rowEl = box.closest('[data-admin-row]');
      var ids = Array.prototype.slice.call(rowEl.querySelectorAll('[data-campus-user]:checked')).map(function (x) { return x.value; });
      var user = d.users.filter(function (u) { return u.id === uid; })[0];
      await S.update('users', uid, { campusIds: ids });
      if (user) user.campusIds = ids;
      var names = ids.map(function (id) { var c = d.campuses.filter(function (x) { return x.id === id; })[0]; return c ? c.name : id; });
      A.log('update', 'permissions', 'Admin ' + (user ? user.name : uid) + ' assigned campuses: ' + (names.join(', ') || 'none'));
      if (rowEl) {
        rowEl.querySelectorAll('[data-campus-user]').forEach(function (x) {
          var pill = x.closest('[data-campus-pill]');
          if (pill) pill.style.cssText = pillStyle(x.checked);
        });
        var countEl = rowEl.querySelector('[data-assigned-count]');
        if (countEl) {
          countEl.textContent = assignedText(ids.length);
          countEl.style.color = ids.length ? '' : 'var(--danger)';
        }
        var savedEl = rowEl.querySelector('[data-saved]');
        if (savedEl) {
          savedEl.hidden = false;
          clearTimeout(rowEl._savedTimer);
          rowEl._savedTimer = setTimeout(function () { savedEl.hidden = true; }, 2000);
        }
      }
      U.toast('Campus assignment saved', 'success');
    }
  });
})();
