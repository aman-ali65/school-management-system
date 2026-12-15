(async function () {
  var session = await ED.shell.init({ role: 'admin', active: 'users' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, h = F.esc, A = ED.audit, D = ED.data, hash = ED.auth.hash;
  var ctx = await D.context(session);
  if (!ctx.isSuper && !ctx.can('users', 'view')) {
    U.toast('You do not have access to user management. Ask the super admin to update the permission matrix.', 'info');
    location.replace('dashboard.html');
    return;
  }

  var ROLES = ['superadmin', 'admin', 'teacher', 'student', 'parent'];
  var ROLE_BADGE = { superadmin: 'primary', admin: 'leave', teacher: 'present', student: 'late', parent: '' };
  var d, filters = { role: '', status: '' };

  async function fetchAll() {
    d = await D.load(['users', 'teachers', 'students', 'campuses', 'classes']);
    ctx = await D.context(session);
  }
  await fetchAll();

  document.getElementById('content').innerHTML =
    U.pageHead('Users', 'Create logins for admins, teachers, students and parents, link them to their records, and control who can sign in. Inactive users cannot log in.',
      U.btn('New user', { variant: 'primary', icon: 'plus', id: 'new-user' })) +
    '<section class="card" id="tbl"></section>';

  /* ---------- lookups ---------- */
  function campusName(id) { return (d.map.campuses[id] || {}).name || ''; }
  function teacherOf(u) { return u.teacherId ? d.map.teachers[u.teacherId] || null : null; }
  /* one entry per child (personId), represented by the current-batch enrollment */
  function persons() {
    var by = {};
    d.students.forEach(function (s) { var k = s.personId || s.id; (by[k] = by[k] || []).push(s); });
    return Object.keys(by).map(function (k) {
      var rows = by[k];
      var rep = rows.filter(function (s) { return s.sessionId === ctx.activeId; })[0] ||
        rows.slice().sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); })[0];
      return { personId: k, row: rep, rows: rows };
    }).sort(function (a, b) { return String(a.row.name).localeCompare(String(b.row.name)); });
  }
  function personLabel(p) {
    var cls = F.className(d.map.classes[p.row.classId]);
    var camp = campusName(p.row.campusId);
    return p.row.name + (cls ? ' — ' + cls : '') + (camp ? ' · ' + camp : '');
  }
  function childrenOf(cnic) {
    var digits = F.digits(cnic);
    if (digits.length !== 13) return [];
    return persons().filter(function (p) {
      return p.rows.some(function (s) { return F.digits(s.fatherCnic) === digits; });
    });
  }
  function activeSupers(exceptId) {
    return d.users.filter(function (u) {
      return u.role === 'superadmin' && u.status === 'active' && u.id !== exceptId;
    }).length;
  }
  /* a non-superadmin may never touch a super admin account */
  function canManage(u) { return ctx.isSuper || u.role !== 'superadmin'; }

  function linkedInfo(u, personMap) {
    if (u.role === 'teacher') {
      var t = teacherOf(u);
      return t ? { main: t.name, sub: 'Teacher record' + (t.status === 'inactive' ? ' · inactive' : '') }
               : { main: 'No teacher record', sub: '' };
    }
    if (u.role === 'student') {
      var p = u.personId ? personMap[u.personId] : null;
      return p ? { main: p.row.name, sub: [F.className(d.map.classes[p.row.classId]), campusName(p.row.campusId)].filter(Boolean).join(' · ') }
               : { main: 'No student linked', sub: '' };
    }
    if (u.role === 'parent') {
      var kids = childrenOf(u.cnic);
      return { main: kids.length + (kids.length === 1 ? ' child' : ' children'),
               sub: kids.map(function (k) { return k.row.name; }).join(', ') };
    }
    return { main: '—', sub: '' };
  }
  /* assigned campus names as a list, for the pills in the table */
  function campusesOf(u, personMap) {
    if (u.role === 'superadmin') return ['All campuses'];
    if (u.role === 'admin') {
      var names = (u.campusIds || []).map(campusName).filter(Boolean);
      return names.length ? names : ['None assigned'];
    }
    if (u.role === 'teacher') { var t = teacherOf(u); var tn = t && campusName(t.campusId); return tn ? [tn] : ['—']; }
    if (u.role === 'student') {
      var p = u.personId ? personMap[u.personId] : null;
      var sn = p && campusName(p.row.campusId);
      return sn ? [sn] : ['—'];
    }
    if (u.role === 'parent') {
      var seen = {}, out = [];
      childrenOf(u.cnic).forEach(function (k) {
        var n = campusName(k.row.campusId);
        if (n && !seen[n]) { seen[n] = 1; out.push(n); }
      });
      return out.length ? out : ['—'];
    }
    return ['—'];
  }
  function campusesText(u, personMap) { return campusesOf(u, personMap).join(', '); }

  function rows() {
    var personMap = {};
    persons().forEach(function (p) { personMap[p.personId] = p; });
    return d.users.slice().sort(function (a, b) {
      return ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || String(a.name).localeCompare(String(b.name));
    }).map(function (u) {
      var linked = linkedInfo(u, personMap);
      return {
        id: u.id, u: u, name: u.name || '',
        login: u.email || (u.cnic ? F.cnic(u.cnic) : '—'),
        loginSub: u.email && u.cnic ? F.cnic(u.cnic) : (!u.email && u.cnic ? 'CNIC login' : ''),
        role: u.role, roleLabel: D.ROLE_LABELS[u.role] || u.role,
        campuses: campusesText(u, personMap), campusList: campusesOf(u, personMap),
        linked: linked.main, linkedSub: linked.sub,
        status: u.status || 'active', twoFactor: u.twoFactorDemo ? 1 : 0,
        self: u.id === session.userId
      };
    });
  }
  function filteredRows() {
    return rows().filter(function (r) {
      return (!filters.role || r.role === filters.role) && (!filters.status || r.status === filters.status);
    });
  }

  var tbl = U.table(document.getElementById('tbl'), {
    rows: filteredRows(), pageSize: 10,
    search: function (r) {
      return [r.name, r.login, F.digits(r.u.cnic), r.roleLabel, r.campuses, r.linked, r.linkedSub, r.status].join(' ');
    },
    searchPlaceholder: 'Search name, email, CNIC or campus',
    toolbar: '<div class="row" style="margin-left:auto;flex-wrap:wrap">' +
      '<select class="select" id="f-role" aria-label="Filter by role" style="width:auto;min-width:140px">' +
      '<option value="">All roles</option>' +
      ROLES.map(function (r) { return '<option value="' + r + '">' + h(D.ROLE_LABELS[r]) + '</option>'; }).join('') + '</select>' +
      '<select class="select" id="f-status" aria-label="Filter by status" style="width:auto;min-width:140px">' +
      '<option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div>',
    onToolbar: function (bar) {
      bar.querySelector('#f-role').addEventListener('change', function (e) { filters.role = e.target.value; tbl.setRows(filteredRows()); });
      bar.querySelector('#f-status').addEventListener('change', function (e) { filters.status = e.target.value; tbl.setRows(filteredRows()); });
    },
    columns: [
      { key: 'name', label: 'User', render: function (r) {
          return '<div class="cell-main">' + U.avatar(r.name) + '<div style="min-width:0"><div>' + h(r.name) +
            (r.self ? ' ' + U.badge('You', 'primary') : '') + '</div></div></div>';
        } },
      { key: 'login', label: 'Login', render: function (r) {
          return '<div style="overflow-wrap:anywhere">' + h(r.login) + '</div>' +
            (r.loginSub ? '<div class="cell-sub">' + h(r.loginSub) + '</div>' : '');
        } },
      { key: 'role', label: 'Role', sort: function (r) { return ROLES.indexOf(r.role); },
        render: function (r) { return U.badge(r.roleLabel, ROLE_BADGE[r.role]); } },
      { key: 'campuses', label: 'Campuses', render: function (r) {
          return '<span class="chip-row">' + (r.campusList || [r.campuses]).map(function (name) {
            return U.badge(name, name === 'All campuses' ? 'primary' : name === 'None assigned' || name === '—' ? 'absent' : 'leave');
          }).join('') + '</span>';
        } },
      { key: 'linked', label: 'Linked record', render: function (r) {
          return '<div style="overflow-wrap:anywhere">' + h(r.linked) + '</div>' +
            (r.linkedSub ? '<div class="cell-sub" style="overflow-wrap:anywhere">' + h(r.linkedSub) + '</div>' : '');
        } },
      { key: 'status', label: 'Status', render: function (r) { return U.statusBadge('active', r.status); } },
      { key: 'twoFactor', label: '2FA', render: function (r) { return r.twoFactor ? U.badge('On', 'primary') : U.badge('Off'); } }
    ],
    actions: [
      { id: 'edit', label: 'Edit user', icon: 'settings', show: function (r) { return canManage(r.u); },
        onClick: function (r) { editUser(r.u); } },
      { id: 'pw', label: 'Reset password', icon: 'key', show: function (r) { return canManage(r.u); },
        onClick: function (r) { resetPw(r.u); } },
      { id: 'deactivate', label: 'Deactivate user', icon: 'user', danger: true,
        show: function (r) { return canManage(r.u) && !r.self && r.status === 'active'; },
        onClick: function (r) { toggle(r.u); } },
      { id: 'reactivate', label: 'Reactivate user', icon: 'check',
        show: function (r) { return canManage(r.u) && r.status !== 'active'; },
        onClick: function (r) { toggle(r.u); } }
    ],
    empty: { icon: 'students', title: 'No users found', message: 'Try a different search or filter, or create a new user.' }
  });
  async function refresh() { await fetchAll(); tbl.setRows(filteredRows(), true); }

  /* ---------- create / edit ---------- */
  function pillStyle(on) {
    return 'gap:8px;padding:6px 12px 6px 8px;border:1px solid ' + (on ? 'var(--primary)' : 'var(--border)') +
      ';border-radius:var(--radius-pill);background:' + (on ? 'var(--primary-soft)' : 'var(--bg-hover)') +
      ';cursor:pointer;font-size:13px;max-width:100%';
  }

  function editUser(u) {
    var isNew = !u;
    if (u && !canManage(u)) { U.toast('Only a super admin can edit a super admin account.', 'danger'); return; }
    var self = !!u && u.id === session.userId;
    var lockRoleStatus = self && !ctx.isSuper;
    var startRole = u ? u.role : 'admin';
    var teacherChoice = u && u.teacherId ? u.teacherId : '__new__';
    var defaultCampus = (ctx.selectedCampusId !== 'all' && d.map.campuses[ctx.selectedCampusId])
      ? ctx.selectedCampusId : ((d.campuses[0] || {}).id || '');

    /* a teacher/student record already linked to another active login cannot be linked again */
    function linkedElsewhere(key, value) {
      return d.users.some(function (x) {
        return x.id !== (u && u.id) && x.status === 'active' && x[key] && x[key] === value;
      });
    }
    var teacherOptions = '<option value="__new__">Create a new teacher record</option>' +
      d.teachers.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }).map(function (t) {
        var taken = linkedElsewhere('teacherId', t.id);
        return '<option value="' + h(t.id) + '"' + (t.id === teacherChoice ? ' selected' : '') + (taken ? ' disabled' : '') + '>' +
          h(t.name + (campusName(t.campusId) ? ' · ' + campusName(t.campusId) : '') + (taken ? ' — already has a login' : '')) + '</option>';
      }).join('');
    var studentOptions = '<option value="">Select a student…</option>' +
      persons().map(function (p) {
        var taken = linkedElsewhere('personId', p.personId);
        return '<option value="' + h(p.personId) + '"' + (u && u.personId === p.personId ? ' selected' : '') + (taken ? ' disabled' : '') + '>' +
          h(personLabel(p) + (taken ? ' — already has a login' : '')) + '</option>';
      }).join('');
    var campusBoxes = d.campuses.map(function (c) {
      var on = !!u && (u.campusIds || []).indexOf(c.id) >= 0;
      return '<label class="row" data-campus-pill style="' + pillStyle(on) + '">' +
        '<span class="switch"><input type="checkbox" data-campus value="' + h(c.id) + '"' + (on ? ' checked' : '') +
        ' aria-label="' + h('Assign to ' + c.name) + '"><span></span></span>' +
        '<span style="overflow-wrap:anywhere">' + h(c.name) + '</span></label>';
    }).join('');

    var body = document.createElement('div');
    body.className = 'stack';
    body.innerHTML =
      '<div class="form-grid">' +
      '<div class="field"><label for="uf-name">Full name <span class="req">*</span></label>' +
      '<input class="input" id="uf-name" value="' + h(u ? u.name : '') + '" autocomplete="off"></div>' +
      '<div class="field"><label for="uf-role">Role <span class="req">*</span></label>' +
      '<select class="select" id="uf-role"' + (lockRoleStatus ? ' disabled' : '') + '>' +
      ROLES.filter(function (r) { return ctx.isSuper || r !== 'superadmin'; }).map(function (r) {
        return '<option value="' + r + '"' + (r === startRole ? ' selected' : '') + '>' + h(D.ROLE_LABELS[r]) + '</option>';
      }).join('') + '</select>' +
      (lockRoleStatus ? '<span class="hint">You cannot change your own role.</span>' : '') + '</div>' +
      '<div class="field"><label for="uf-email">Email <span class="req" id="uf-email-req">*</span></label>' +
      '<input class="input" id="uf-email" type="email" value="' + h(u ? u.email || '' : '') + '" autocomplete="off">' +
      '<span class="hint" id="uf-email-hint">Used to log in.</span></div>' +
      '<div class="field"><label for="uf-cnic">CNIC <span class="req" id="uf-cnic-req" hidden>*</span></label>' +
      '<input class="input" id="uf-cnic" value="' + h(u ? u.cnic || '' : '') + '" placeholder="35202-1234567-1" autocomplete="off">' +
      '<span class="hint" id="uf-cnic-hint">Optional.</span></div>' +
      '<div class="field"><label for="uf-password">Password' + (isNew ? ' <span class="req">*</span>' : '') + '</label>' +
      '<input class="input" id="uf-password" type="password" autocomplete="new-password">' +
      '<span class="hint">' + (isNew ? 'At least 6 characters. Share it with the user; they can change it after login.'
                                      : 'Leave blank to keep the current password.') + '</span></div>' +
      '<div class="field"><label for="uf-status">Status</label>' +
      '<select class="select" id="uf-status"' + (lockRoleStatus ? ' disabled' : '') + '>' +
      '<option value="active"' + (!u || u.status === 'active' ? ' selected' : '') + '>Active — can log in</option>' +
      '<option value="inactive"' + (u && u.status !== 'active' ? ' selected' : '') + '>Inactive — cannot log in</option></select>' +
      (lockRoleStatus ? '<span class="hint">You cannot change your own status.</span>' : '') + '</div>' +
      '</div>' +

      '<div class="field" data-section="admin"><span class="label">Campuses <span class="req">*</span></span>' +
      '<div class="chip-row">' + campusBoxes + '</div>' +
      '<span class="hint">The admin can only access the campuses selected here.</span></div>' +

      '<div class="stack" data-section="teacher" style="gap:var(--s2)">' +
      '<div class="field"><label for="uf-teacher">Teacher record <span class="req">*</span></label>' +
      '<select class="select" id="uf-teacher">' + teacherOptions + '</select>' +
      '<span class="hint">Link an existing teacher, or create a new teacher record for this login.</span></div>' +
      '<div class="field" id="uf-new-teacher-campus"><label for="uf-teacher-campus">Campus <span class="req">*</span></label>' +
      '<select class="select" id="uf-teacher-campus">' +
      d.campuses.map(function (c) {
        return '<option value="' + h(c.id) + '"' + (c.id === defaultCampus ? ' selected' : '') + '>' + h(c.name) + '</option>';
      }).join('') + '</select>' +
      '<span class="hint">The new teacher record uses the name and email above. Salary and other details can be filled in later on the Teachers page.</span></div></div>' +

      '<div class="field" data-section="student"><label for="uf-student">Student <span class="req">*</span></label>' +
      '<select class="select" id="uf-student">' + studentOptions + '</select>' +
      '<span class="hint">The student login only sees this student\'s own attendance, results and fees.</span></div>' +

      '<div class="field" data-section="parent"><span class="label">Linked children</span>' +
      '<p class="muted" id="uf-children" style="font-size:13px"></p>' +
      '<span class="hint">Children are linked automatically when their father CNIC matches the CNIC above. The parent logs in with that CNIC.</span></div>' +

      '<div class="field" data-section="superadmin"><span class="label">Campuses</span>' +
      '<p class="muted" style="font-size:13px">Super admins can access all campuses and change permissions.</p></div>' +

      '<div class="form-error" id="uf-error" role="alert" hidden></div>';

    function q(sel) { return body.querySelector(sel); }
    function paintChildren() {
      var kids = childrenOf(q('#uf-cnic').value);
      q('#uf-children').textContent = F.digits(q('#uf-cnic').value).length !== 13
        ? 'Enter a 13-digit CNIC to see the children it links.'
        : kids.length
          ? kids.length + (kids.length === 1 ? ' child' : ' children') + ' linked: ' +
            kids.map(function (k) { return k.row.name; }).join(', ')
          : 'No children match this CNIC yet. The parent account can still be created.';
    }
    function syncRole() {
      var role = q('#uf-role').value;
      body.querySelectorAll('[data-section]').forEach(function (el) {
        el.hidden = el.dataset.section !== role;
      });
      q('#uf-email-req').hidden = role === 'parent';
      q('#uf-email-hint').textContent = role === 'parent'
        ? 'Optional for parents — they log in with their CNIC.'
        : 'Used to log in.';
      q('#uf-cnic-req').hidden = role !== 'parent';
      q('#uf-cnic-hint').textContent = role === 'parent'
        ? 'Required. Used to log in and to link children.'
        : 'Optional.';
      q('#uf-new-teacher-campus').hidden = q('#uf-teacher').value !== '__new__';
      paintChildren();
    }
    q('#uf-role').addEventListener('change', syncRole);
    q('#uf-cnic').addEventListener('input', paintChildren);
    q('#uf-teacher').addEventListener('change', function () {
      syncRole();
      var t = d.map.teachers[q('#uf-teacher').value];
      if (t && isNew) {
        if (!q('#uf-name').value.trim()) q('#uf-name').value = t.name;
        if (!q('#uf-email').value.trim() && t.email) q('#uf-email').value = t.email;
      }
    });
    body.querySelectorAll('[data-campus]').forEach(function (box) {
      box.addEventListener('change', function () {
        box.closest('[data-campus-pill]').style.cssText = pillStyle(box.checked);
      });
    });
    syncRole();

    function fail(msg, el) {
      var err = q('#uf-error');
      err.textContent = msg;
      err.hidden = false;
      if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
      return false;
    }

    U.modal({
      title: isNew ? 'New user' : 'Edit user', body: body, size: 'wide',
      actions: [
        { label: 'Cancel', variant: 'secondary', value: false },
        { label: isNew ? 'Create user' : 'Save changes', variant: 'primary', value: true, onClick: async function () {
          body.querySelectorAll('[aria-invalid]').forEach(function (x) { x.removeAttribute('aria-invalid'); });
          q('#uf-error').hidden = true;
          var name = q('#uf-name').value.trim();
          var role = q('#uf-role').value;
          var email = q('#uf-email').value.trim();
          var cnicDigits = F.digits(q('#uf-cnic').value);
          var password = q('#uf-password').value;
          var status = q('#uf-status').value;
          var campusIds = Array.prototype.slice.call(body.querySelectorAll('[data-campus]:checked'))
            .map(function (x) { return x.value; });
          var teacherSel = q('#uf-teacher').value;
          var studentSel = q('#uf-student').value;

          if (!name) return fail('Full name is required.', q('#uf-name'));
          if (role === 'superadmin' && !ctx.isSuper) return fail('Only a super admin can create or edit a super admin account.', q('#uf-role'));
          if (lockRoleStatus && (role !== u.role || status !== (u.status || 'active'))) {
            return fail('You cannot change your own role or status.');
          }
          if (role !== 'parent' && !email) return fail('Email is required for this role.', q('#uf-email'));
          if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Enter a valid email address.', q('#uf-email'));
          if (role === 'parent' && cnicDigits.length !== 13) return fail('A parent needs a 13-digit CNIC to log in.', q('#uf-cnic'));
          if (cnicDigits && cnicDigits.length !== 13) return fail('CNIC must be 13 digits.', q('#uf-cnic'));
          if (isNew && password.length < 6) return fail('Password must be at least 6 characters.', q('#uf-password'));
          if (!isNew && password && password.length < 6) return fail('Password must be at least 6 characters, or leave it blank to keep the current one.', q('#uf-password'));
          if (role === 'admin' && !campusIds.length) return fail('Select at least one campus for this admin.');
          if (role === 'teacher' && !teacherSel) return fail('Select a teacher record, or create a new one.', q('#uf-teacher'));
          if (role === 'teacher' && teacherSel === '__new__' && !q('#uf-teacher-campus').value) {
            return fail('Select a campus for the new teacher record.', q('#uf-teacher-campus'));
          }
          if (role === 'student' && !studentSel) return fail('Select the student this login belongs to.', q('#uf-student'));
          if (email && d.users.some(function (x) {
            return x.id !== (u && u.id) && x.email && x.email.toLowerCase() === email.toLowerCase();
          })) return fail('Another account already uses this email.', q('#uf-email'));
          if (role === 'parent' && status === 'active' && d.users.some(function (x) {
            return x.id !== (u && u.id) && x.role === 'parent' && x.status === 'active' && F.digits(x.cnic) === cnicDigits;
          })) return fail('Another active parent account already uses this CNIC.', q('#uf-cnic'));
          if (role === 'teacher' && teacherSel !== '__new__' && linkedElsewhere('teacherId', teacherSel)) {
            return fail('That teacher already has a login account.', q('#uf-teacher'));
          }
          if (role === 'student' && linkedElsewhere('personId', studentSel)) {
            return fail('That student already has a login account.', q('#uf-student'));
          }
          if (self && status !== 'active') return fail('You cannot deactivate your own account.', q('#uf-status'));
          if (u && u.role === 'superadmin' && u.status === 'active' &&
              (role !== 'superadmin' || status !== 'active') && !activeSupers(u.id)) {
            return fail('This is the last active super admin. Add another super admin before demoting or deactivating this account.');
          }

          try {
            var teacherId = u ? u.teacherId || null : null;
            var personId = u ? u.personId || null : null;
            if (role === 'teacher') {
              if (teacherSel === '__new__') {
                var created = await S.insert('teachers', {
                  name: name, email: email, phone: '', qualification: '', joiningDate: '',
                  baseSalary: 0, campusId: q('#uf-teacher-campus').value,
                  canEditProfile: false, status: status
                });
                teacherId = created.id;
              } else {
                teacherId = teacherSel;
              }
            }
            if (role === 'student') personId = studentSel;

            var patch = {
              name: name, email: email, cnic: cnicDigits ? F.cnic(cnicDigits) : '',
              role: role, status: status,
              /* non-admins keep any previous campus assignment, harmless if the role changes back */
              campusIds: role === 'admin' ? campusIds : (u ? u.campusIds || [] : []),
              teacherId: teacherId, personId: personId
            };
            if (password) patch.passwordHash = hash(password);

            if (isNew) {
              patch.twoFactorDemo = false;
              await S.insert('users', patch);
              A.log('create', 'users', 'Created ' + D.ROLE_LABELS[role] + ' user ' + name +
                ' (' + (email || F.cnic(cnicDigits)) + ')' +
                (role === 'admin' ? ' for ' + campusIds.map(campusName).filter(Boolean).join(', ') : ''));
              U.toast('User created', 'success');
            } else {
              await S.update('users', u.id, patch);
              if (role !== u.role) {
                A.log('update', 'users', 'Changed role of ' + name + ' from ' +
                  D.ROLE_LABELS[u.role] + ' to ' + D.ROLE_LABELS[role]);
              }
              if (status !== (u.status || 'active')) {
                A.log('update', 'users', (status === 'active' ? 'Reactivated' : 'Deactivated') +
                  ' user ' + name + ' (' + D.ROLE_LABELS[role] + ')');
              }
              if (password) A.log('update', 'users', 'Reset password for ' + name);
              if (role === u.role && status === (u.status || 'active') && !password) {
                A.log('update', 'users', 'Updated user ' + name + ' (' + D.ROLE_LABELS[role] + ')');
              }
              U.toast('User saved', 'success');
            }

            /* keep the linked teacher record in step, like the Teachers page does */
            if (role === 'teacher' && teacherSel !== '__new__' && d.map.teachers[teacherId]) {
              var t = d.map.teachers[teacherId];
              if (t.name !== name || (t.email || '') !== email || t.status !== status) {
                await S.update('teachers', teacherId, { name: name, email: email, status: status });
              }
            }
            await refresh();
            return true;
          } catch (e) {
            return fail('Something went wrong while saving. Please try again.');
          }
        } }
      ]
    });
  }

  /* ---------- reset password / activate-deactivate ---------- */
  async function resetPw(u) {
    if (!canManage(u)) { U.toast('Only a super admin can reset a super admin password.', 'danger'); return; }
    var v = await U.form({
      title: 'Reset password for ' + u.name, submitLabel: 'Reset password',
      fields: [{ name: 'password', label: 'New password', type: 'password', required: true, full: true,
                 hint: 'At least 6 characters. Share it with the user; they can change it after login.' }],
      validate: function (x) { return x.password.length < 6 ? 'Password must be at least 6 characters.' : null; }
    });
    if (!v) return;
    await S.update('users', u.id, { passwordHash: hash(v.password) });
    A.log('update', 'users', 'Reset password for ' + u.name);
    U.toast('Password reset', 'success');
    refresh();
  }

  async function toggle(u) {
    if (!canManage(u)) { U.toast('Only a super admin can change a super admin account.', 'danger'); return; }
    var next = u.status === 'active' ? 'inactive' : 'active';
    if (next === 'inactive') {
      if (u.id === session.userId) { U.toast('You cannot deactivate your own account.', 'danger'); return; }
      if (u.role === 'superadmin' && !activeSupers(u.id)) {
        U.toast('This is the last active super admin and cannot be deactivated.', 'danger');
        return;
      }
      var ok = await U.confirm({
        title: 'Deactivate ' + u.name + '?',
        message: 'They will not be able to log in until the account is reactivated. Their records are kept.',
        confirmLabel: 'Deactivate', danger: true
      });
      if (!ok) return;
    } else if (u.role === 'parent' && d.users.some(function (x) {
      return x.id !== u.id && x.role === 'parent' && x.status === 'active' &&
        F.digits(x.cnic) && F.digits(x.cnic) === F.digits(u.cnic);
    })) {
      U.toast('Another active parent account already uses this CNIC.', 'danger');
      return;
    }
    await S.update('users', u.id, { status: next });
    if (u.role === 'teacher' && u.teacherId && d.map.teachers[u.teacherId]) {
      await S.update('teachers', u.teacherId, { status: next });
    }
    A.log('update', 'users', (next === 'active' ? 'Reactivated' : 'Deactivated') +
      ' user ' + u.name + ' (' + (D.ROLE_LABELS[u.role] || u.role) + ')');
    U.toast(u.name + ' is now ' + next, 'success');
    refresh();
  }

  document.getElementById('new-user').addEventListener('click', function () { editUser(null); });
})();
