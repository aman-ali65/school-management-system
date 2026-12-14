(async function () {
  var role = document.body.dataset.role || 'admin';
  var session = await ED.shell.init({ role: role, active: 'fingerprint' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, I = ED.icons, h = F.esc, A = ED.audit, D = ED.data;
  var ctx = await D.context(session);
  var today = F.today();
  var d = await D.load(['students', 'classes', 'campuses', 'holidays', 'teachers']);
  var state = { campusId: '', classId: '', date: today };

  /* classes this user may mark: admin/super = allowed campuses, teacher = own classes */
  function markableClasses() {
    var list = ctx.isAdmin
      ? d.classes.filter(function (c) {
          return c.sessionId === ctx.activeId && ctx.allowedCampusIds.indexOf(c.campusId) >= 0 &&
            (!state.campusId || c.campusId === state.campusId);
        })
      : ctx.viewClasses.filter(function (c) { return c.sessionId === ctx.activeId; });
    return list.sort(function (a, b) {
      return String(ctx.campusName(a.campusId)).localeCompare(String(ctx.campusName(b.campusId))) ||
        (parseInt(a.name, 10) || 0) - (parseInt(b.name, 10) || 0) || String(a.section).localeCompare(String(b.section));
    });
  }
  if (ctx.isAdmin) {
    state.campusId = (ctx.selectedCampusId !== 'all' && ctx.allowedCampusIds.indexOf(ctx.selectedCampusId) >= 0)
      ? ctx.selectedCampusId : (ctx.allowedCampusIds[0] || '');
  }

  document.getElementById('content').innerHTML =
    U.pageHead('Fingerprint attendance', 'Mark student attendance with a fingerprint scan.') +
    '<div class="callout warn" style="margin-bottom:var(--s3)">' + I.svg('fingerprint', 18) +
      '<span><b>Demo:</b> the button simulates a fingerprint scan. Real device integration needs backend/hardware.</span></div>' +
    '<div class="filters card card-pad">' +
      (ctx.isAdmin ? '<div class="field"><label for="fp-campus">Campus</label><select class="select" id="fp-campus"></select></div>' : '') +
      '<div class="field"><label for="fp-class">Class</label><select class="select" id="fp-class"></select></div>' +
      '<div class="field"><label for="fp-date">Date</label><input class="input" type="date" id="fp-date" value="' + today + '" max="' + today + '"></div>' +
    '</div>' +
    '<div id="fp-info" class="stack" style="margin-top:var(--s3)"></div>' +
    '<section class="card" style="margin-top:var(--s3)" id="fp-card"></section>';

  var campusEl = document.getElementById('fp-campus'), classEl = document.getElementById('fp-class'),
      dateEl = document.getElementById('fp-date'), infoEl = document.getElementById('fp-info'),
      cardEl = document.getElementById('fp-card');
  var students = [], records = [], scanning = {};

  function holidayInfo(date) {
    if (D.isSunday(date)) return 'Sunday is a weekly holiday, so attendance is not taken.';
    var hol = d.holidays.filter(function (x) { return x.date === date; })[0];
    return hol ? hol.title + ' is a school holiday, so attendance is not taken.' : '';
  }
  function locked() {
    return !!holidayInfo(state.date) || (!ctx.isAdmin && state.date !== today);
  }
  function presentRecord(studentId) {
    return records.filter(function (r) {
      return r.studentId === studentId && (r.status === 'P' || r.status === 'L');
    })[0] || null;
  }
  function fingerprintRecord(studentId) {
    return records.filter(function (r) { return r.studentId === studentId && r.source === 'fingerprint'; })[0] || null;
  }

  function fillSelectors() {
    if (campusEl) {
      campusEl.innerHTML = U.options(ctx.campuses, 'id', function (c) { return c.name; }, state.campusId);
    }
    var classes = markableClasses();
    if (!classes.some(function (c) { return c.id === state.classId; })) state.classId = classes.length ? classes[0].id : '';
    classEl.innerHTML = classes.length
      ? classes.map(function (c) {
          var label = c.name + '-' + c.section + (ctx.isAdmin ? '' : ' (' + ctx.campusName(c.campusId) + ')');
          return '<option value="' + h(c.id) + '"' + (c.id === state.classId ? ' selected' : '') + '>' + h(label) + '</option>';
        }).join('')
      : '<option value="">No classes</option>';
  }

  async function load() {
    fillSelectors();
    if (!state.classId) {
      infoEl.innerHTML = ''; cardEl.innerHTML = U.empty('classes', 'No classes available', 'Ask the admin to assign a class.');
      return;
    }
    students = d.students.filter(function (s) { return s.classId === state.classId && s.status === 'active'; })
      .sort(function (a, b) { return (parseInt(a.rollNo, 10) || 0) - (parseInt(b.rollNo, 10) || 0) || a.name.localeCompare(b.name); });
    records = await S.query('attendance', function (a) { return a.classId === state.classId && a.date === state.date; });
    paint();
  }

  function paint() {
    var hol = holidayInfo(state.date), msg = '';
    if (hol) msg += '<div class="callout warn">' + I.svg('info', 18) + '<span>' + h(hol) + '</span></div>';
    if (!ctx.isAdmin && state.date !== today) {
      msg += '<div class="callout warn">' + I.svg('info', 18) + '<span>Past days are view-only for teachers. Ask the admin to change a past record.</span></div>';
    }
    infoEl.innerHTML = msg;
    if (!students.length) { cardEl.innerHTML = U.empty('students', 'No active students in this class', ''); return; }
    var present = students.filter(function (s) { return presentRecord(s.id); }).length;
    cardEl.innerHTML =
      '<div class="table-toolbar"><div class="summary-chips">' +
        U.badge(present + ' present', 'present') + U.badge((students.length - present) + ' remaining', present === students.length ? 'present' : 'late') +
        '<span class="small muted">' + F.date(state.date) + '</span></div></div>' +
      '<div class="table-wrap"><table class="table rowcards"><thead><tr><th>Roll</th><th>Student</th><th>Status</th><th class="num"><span class="sr-only">Fingerprint</span></th></tr></thead><tbody>' +
      students.map(function (s) {
        var fp = fingerprintRecord(s.id), pres = presentRecord(s.id), isScanning = !!scanning[s.id];
        var status = fp
          ? U.badge('Present ' + F.time(fp.markedAt), 'present') + ' <span class="small muted">fingerprint</span>'
          : pres
            ? U.badge('Already marked present', 'present')
            : U.badge('Not marked', 'late');
        var action = '';
        if (!locked()) {
          if (fp) action = '<button type="button" class="btn btn-secondary btn-sm" data-fp-undo="' + h(s.id) + '">Undo</button>';
          else if (!pres) action = '<button type="button" class="btn btn-primary btn-sm" data-fp-mark="' + h(s.id) + '"' +
            (isScanning ? ' disabled aria-busy="true"' : '') + '>' + I.svg('fingerprint', 16) +
            (isScanning ? 'Scanning...' : 'Scan fingerprint') + '</button>';
        }
        return '<tr><td data-label="Roll">' + h(s.rollNo || '-') + '</td>' +
          '<td class="td-title" data-label="Student"><div class="cell-main">' + U.avatar(s.name) + '<span>' + h(s.name) + '</span></div></td>' +
          '<td data-label="Status">' + status + '</td>' +
          '<td class="td-actions" data-label="Fingerprint"><div class="row-actions">' + action + '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
    cardEl.querySelectorAll('[data-fp-mark]').forEach(function (b) {
      b.addEventListener('click', function () { mark(b.dataset.fpMark); });
    });
    cardEl.querySelectorAll('[data-fp-undo]').forEach(function (b) {
      b.addEventListener('click', function () { undo(b.dataset.fpUndo); });
    });
  }

  async function mark(studentId) {
    var s = students.filter(function (x) { return x.id === studentId; })[0];
    if (!s || scanning[studentId] || locked()) return;
    /* re-check against storage so a double click / other tab cannot duplicate */
    var fresh = await S.query('attendance', function (a) {
      return a.classId === state.classId && a.date === state.date && a.studentId === studentId &&
        (a.status === 'P' || a.status === 'L');
    });
    if (fresh.length) { records = await S.query('attendance', function (a) { return a.classId === state.classId && a.date === state.date; }); paint(); return U.toast(s.name + ' is already marked present today.', 'info'); }
    scanning[studentId] = true; paint();
    await new Promise(function (res) { setTimeout(res, 700); }); /* simulated scan */
    var cls = d.map.classes[state.classId];
    var rec = await S.insert('attendance', {
      date: state.date, classId: state.classId, subjectId: D.GENERAL_ID, studentId: studentId,
      status: 'P', source: 'fingerprint',
      markedBy: ctx.teacherId || session.userId, markedByName: session.name,
      markedAt: new Date().toISOString()
    });
    records.push(rec);
    delete scanning[studentId];
    A.log('create', 'attendance', 'Fingerprint attendance: ' + s.name + ' present in class ' +
      (cls ? cls.name + '-' + cls.section : '') + ' (' + ctx.campusName(cls ? cls.campusId : '') + ') on ' + F.date(state.date));
    U.toast(s.name + ' marked present', 'success');
    paint();
  }

  async function undo(studentId) {
    var s = students.filter(function (x) { return x.id === studentId; })[0];
    var fp = fingerprintRecord(studentId);
    if (!s || !fp || locked()) return;
    await S.remove('attendance', fp.id);
    records = records.filter(function (r) { return r.id !== fp.id; });
    var cls = d.map.classes[state.classId];
    A.log('delete', 'attendance', 'Removed fingerprint attendance mark for ' + s.name + ' in class ' +
      (cls ? cls.name + '-' + cls.section : '') + ' (' + ctx.campusName(cls ? cls.campusId : '') + ') on ' + F.date(state.date));
    U.toast('Fingerprint mark removed for ' + s.name, 'success');
    paint();
  }

  if (campusEl) campusEl.addEventListener('change', function () { state.campusId = campusEl.value; state.classId = ''; load(); });
  classEl.addEventListener('change', function () { state.classId = classEl.value; load(); });
  dateEl.addEventListener('change', function () { state.date = dateEl.value || today; load(); });

  load();
})();
