(async function () {
  var role = document.body.dataset.role || 'admin';
  var session = await ED.shell.init({ role: role, active: 'fingerprint' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, I = ED.icons, h = F.esc, A = ED.audit, D = ED.data;
  var ctx = await D.context(session);
  var today = F.today();
  var d = await D.load(['students', 'classes', 'campuses', 'holidays', 'teachers']);
  var state = { campusId: '', classId: '', date: today };
  var settings = ctx.settings;
  var startTime = settings.schoolStartTime || '08:00';
  var grace = Number(settings.lateGraceMinutes); if (!isFinite(grace) || grace < 0) grace = 15;
  function lateAfterOf(t) {
    var p = String(t.startTime).split(':'), m = (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0) + t.lateGraceMinutes;
    var hh = Math.floor(m / 60) % 24, mm = m % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  function classTiming() {
    return D.classTiming(d.map.classes[state.classId], settings);
  }
  function timingSettings() {
    return D.timingSettings(d.map.classes[state.classId], settings);
  }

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
    U.pageHead('Fingerprint attendance', 'One scan checks a student in, a second scan checks them out.') +
    '<div class="callout warn" style="margin-bottom:var(--s3)">' + I.svg('fingerprint', 18) +
      '<span><b>Demo:</b> the button simulates a fingerprint scan. Real device integration needs backend/hardware.</span></div>' +
    '<div class="callout" style="margin-bottom:var(--s3)">' + I.svg('info', 18) +
      '<span id="fp-timing-info"></span></div>' +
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
  /* teacher undo: snapshot of the record before their last scan today */
  var lastAction = null;

  function holidayInfo(date) {
    if (D.isSunday(date)) return 'Sunday is a weekly holiday, so attendance is not taken.';
    var hol = d.holidays.filter(function (x) { return x.date === date; })[0];
    return hol ? hol.title + ' is a school holiday, so attendance is not taken.' : '';
  }
  function locked() {
    return !!holidayInfo(state.date) || (!ctx.isAdmin && state.date !== today);
  }
  /* the one daily record for a student (check-in record wins if old data has duplicates) */
  function recordOf(studentId) {
    var mine = records.filter(function (r) { return r.studentId === studentId; });
    mine.sort(function (a, b) {
      return ((b.checkIn ? 1 : 0) - (a.checkIn ? 1 : 0)) ||
        String(b.markedAt || '').localeCompare(String(a.markedAt || ''));
    });
    return mine[0] || null;
  }
  function classLabel() {
    var cls = d.map.classes[state.classId];
    return (cls ? cls.name + '-' + cls.section : '') + ' (' + ctx.campusName(cls ? cls.campusId : '') + ')';
  }
  /* scan time: now; for a past date (admin) the same time of day on that date */
  function scanTime() {
    var n = new Date();
    if (state.date === today) return n.toISOString();
    var p = state.date.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2], n.getHours(), n.getMinutes(), n.getSeconds()).toISOString();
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
    var ti = document.getElementById('fp-timing-info');
    if (ti) {
      var t = classTiming(), cls = d.map.classes[state.classId];
      ti.innerHTML = (cls ? 'Class <b>' + h(F.className(cls)) + '</b> timing: <b>' + h(t.startTime) +
        (t.endTime ? ' - ' + h(t.endTime) : '') + '</b> with ' + t.lateGraceMinutes +
        ' minutes grace, so check-in after <b>' + lateAfterOf(t) + '</b> is <b>Late</b>. ' : '') +
        'Check-out within 3 hours of check-in is <b>Leave</b>; staying more than 3 hours is <b>Present</b> (or Late if the check-in was late).';
    }
    var hol = holidayInfo(state.date), msg = '';
    if (hol) msg += '<div class="callout warn">' + I.svg('info', 18) + '<span>' + h(hol) + '</span></div>';
    if (!ctx.isAdmin && state.date !== today) {
      msg += '<div class="callout warn">' + I.svg('info', 18) + '<span>Past days are view-only for teachers. Ask the admin to change a past record.</span></div>';
    }
    infoEl.innerHTML = msg;
    if (!students.length) { cardEl.innerHTML = U.empty('students', 'No active students in this class', ''); return; }
    var n = { P: 0, A: 0, L: 0, LV: 0, none: 0, pendingOut: 0 };
    students.forEach(function (s) {
      var r = recordOf(s.id);
      if (!r) n.none++; else n[r.status] = (n[r.status] || 0) + 1;
      if (r && r.checkIn && !r.checkOut) n.pendingOut++;
    });
    cardEl.innerHTML =
      '<div class="table-toolbar"><div class="summary-chips">' +
        U.badge('Present ' + n.P, 'present') + U.badge('Late ' + n.L, 'late') +
        U.badge('Leave ' + n.LV, 'leave') + U.badge('Absent ' + n.A, 'absent') +
        (n.none ? U.badge('Not marked ' + n.none) : '') +
        (n.pendingOut ? U.badge('Check-out pending ' + n.pendingOut, 'late') : '') +
        '<span class="small muted">' + F.date(state.date) + '</span></div></div>' +
      '<div class="table-wrap"><table class="table rowcards"><thead><tr><th>Roll</th><th>Student</th><th>Status</th><th class="num"><span class="sr-only">Fingerprint</span></th></tr></thead><tbody>' +
      students.map(function (s) {
        var rec = recordOf(s.id), isScanning = !!scanning[s.id];
        var status, action = '';
        if (!rec) {
          status = U.badge('Not marked', 'late');
        } else {
          status = U.statusBadge('att', rec.status);
          if (rec.checkIn) status += ' <span class="small muted">In ' + F.time(rec.checkIn) + '</span>';
          if (rec.checkOut) status += ' <span class="small muted">Out ' + F.time(rec.checkOut) + '</span>';
          else if (rec.checkIn) status += ' ' + U.badge('Check-out pending', 'late');
          if (!rec.checkIn) status += ' <span class="small muted">marked manually</span>';
          else if (rec.source === 'fingerprint') status += ' <span class="small muted">fingerprint</span>';
        }
        if (!locked()) {
          if (rec && rec.checkIn && rec.checkOut) {
            action = '<button type="button" class="btn btn-secondary btn-sm" disabled>Checked out</button>';
          } else {
            action = '<button type="button" class="btn btn-primary btn-sm" data-fp-scan="' + h(s.id) + '"' +
              (isScanning ? ' disabled aria-busy="true"' : '') + '>' + I.svg('fingerprint', 16) +
              (isScanning ? 'Scanning...' : rec && rec.checkIn ? 'Scan check-out' : 'Scan check-in') + '</button>';
          }
        }
        /* admin can reset a fingerprint record; a teacher can undo their own last scan today */
        if (rec && (rec.checkIn || rec.checkOut) && ctx.isAdmin) {
          action += ' <button type="button" class="btn btn-secondary btn-sm" data-fp-reset="' + h(s.id) + '">Reset</button>';
        } else if (!ctx.isAdmin && lastAction && lastAction.studentId === s.id && state.date === today) {
          action += ' <button type="button" class="btn btn-secondary btn-sm" data-fp-undo="' + h(s.id) + '">Undo</button>';
        }
        return '<tr><td data-label="Roll">' + h(s.rollNo || '-') + '</td>' +
          '<td class="td-title" data-label="Student"><div class="cell-main">' + U.avatar(s.name) + '<span>' + h(s.name) + '</span></div></td>' +
          '<td data-label="Status">' + status + '</td>' +
          '<td class="td-actions" data-label="Fingerprint"><div class="row-actions">' + action + '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
    cardEl.querySelectorAll('[data-fp-scan]').forEach(function (b) {
      b.addEventListener('click', function () { scan(b.dataset.fpScan); });
    });
    cardEl.querySelectorAll('[data-fp-reset]').forEach(function (b) {
      b.addEventListener('click', function () { reset(b.dataset.fpReset); });
    });
    cardEl.querySelectorAll('[data-fp-undo]').forEach(function (b) {
      b.addEventListener('click', function () { undo(b.dataset.fpUndo); });
    });
  }

  async function refresh() {
    records = await S.query('attendance', function (a) { return a.classId === state.classId && a.date === state.date; });
    paint();
  }

  async function scan(studentId) {
    var s = students.filter(function (x) { return x.id === studentId; })[0];
    if (!s || scanning[studentId] || locked()) return;
    scanning[studentId] = true; paint();
    await new Promise(function (res) { setTimeout(res, 700); }); /* simulated scan */
    /* re-check against storage so a double click / other tab cannot duplicate */
    var fresh = await S.query('attendance', function (a) {
      return a.classId === state.classId && a.date === state.date && a.studentId === studentId;
    });
    fresh.sort(function (a, b) {
      return ((b.checkIn ? 1 : 0) - (a.checkIn ? 1 : 0)) ||
        String(b.markedAt || '').localeCompare(String(a.markedAt || ''));
    });
    var rec = fresh[0] || null, at = scanTime(), now = new Date().toISOString();
    delete scanning[studentId];
    if (rec && rec.checkIn && rec.checkOut) {
      await refresh();
      return U.toast(s.name + ' has already checked in and out today.', 'info');
    }
    lastAction = { studentId: studentId, classId: state.classId, date: state.date, prev: rec ? Object.assign({}, rec) : null };
    if (rec && rec.checkIn) {
      /* second scan: check-out, status recomputed (within 3h = Leave) */
      var outStatus = D.fingerprintStatus(rec.checkIn, at, timingSettings());
      await S.update('attendance', rec.id, { checkOut: at, status: outStatus, source: 'fingerprint', subjectId: D.GENERAL_ID });
      A.log('update', 'attendance', 'Fingerprint check-out: ' + s.name + ' in class ' + classLabel() +
        ' at ' + F.time(at) + ' on ' + F.date(state.date) + ' (' + U.statLabel('att', outStatus) + ')');
      U.toast(s.name + ' checked out at ' + F.time(at) + ' - ' + U.statLabel('att', outStatus), 'success');
    } else if (rec) {
      /* manual record without check-in (even Absent/Leave): the scan checks
         the student in on the same daily record, no duplicate is created */
      var inStatus = D.fingerprintStatus(at, null, timingSettings());
      await S.update('attendance', rec.id, { checkIn: at, checkOut: null, status: inStatus, source: 'fingerprint',
        subjectId: D.GENERAL_ID, prevStatus: rec.status, prevSource: rec.source || 'manual',
        markedBy: ctx.teacherId || session.userId, markedByName: session.name, markedAt: now });
      A.log('update', 'attendance', 'Fingerprint check-in: ' + s.name + ' in class ' + classLabel() +
        ' at ' + F.time(at) + ' on ' + F.date(state.date) + ' (' + U.statLabel('att', inStatus) + ', was ' + U.statLabel('att', rec.status) + ')');
      U.toast(s.name + ' checked in at ' + F.time(at) + ' - ' + U.statLabel('att', inStatus), 'success');
    } else {
      var newStatus = D.fingerprintStatus(at, null, timingSettings());
      await S.insert('attendance', {
        date: state.date, classId: state.classId, subjectId: D.GENERAL_ID, studentId: studentId,
        status: newStatus, source: 'fingerprint', checkIn: at, checkOut: null,
        markedBy: ctx.teacherId || session.userId, markedByName: session.name, markedAt: now
      });
      A.log('create', 'attendance', 'Fingerprint check-in: ' + s.name + ' in class ' + classLabel() +
        ' at ' + F.time(at) + ' on ' + F.date(state.date) + ' (' + U.statLabel('att', newStatus) + ')');
      U.toast(s.name + ' checked in at ' + F.time(at) + ' - ' + U.statLabel('att', newStatus), 'success');
    }
    await refresh();
  }

  /* admin reset: clear the fingerprint times; a record that was manual
     before the scan goes back to that status, a fingerprint-only record
     is removed */
  async function reset(studentId) {
    var s = students.filter(function (x) { return x.id === studentId; })[0];
    var rec = recordOf(studentId);
    if (!s || !rec || !ctx.isAdmin) return;
    var ok = await U.confirm({ title: 'Reset fingerprint attendance?',
      message: 'This clears the check-in/out times of ' + s.name + ' for ' + F.date(state.date) +
        (rec.prevStatus ? ' and restores the earlier manual status (' + U.statLabel('att', rec.prevStatus) + ').' : ' and removes the record.'),
      confirmLabel: 'Reset', danger: true });
    if (!ok) return;
    if (rec.prevStatus) {
      await S.update('attendance', rec.id, { checkIn: null, checkOut: null, status: rec.prevStatus,
        source: rec.prevSource || 'manual', prevStatus: null, prevSource: null });
    } else {
      await S.remove('attendance', rec.id);
    }
    if (lastAction && lastAction.studentId === studentId) lastAction = null;
    A.log('delete', 'attendance', 'Reset fingerprint attendance for ' + s.name + ' in class ' + classLabel() + ' on ' + F.date(state.date));
    U.toast('Fingerprint attendance reset for ' + s.name, 'success');
    await refresh();
  }

  /* teacher undo of their own last scan today: restore the record as it was */
  async function undo(studentId) {
    var s = students.filter(function (x) { return x.id === studentId; })[0];
    if (!s || !lastAction || lastAction.studentId !== studentId || state.date !== today) return;
    var rec = recordOf(studentId), prev = lastAction.prev;
    if (prev) {
      var patch = Object.assign({}, prev); delete patch.id; delete patch.createdAt;
      await S.update('attendance', prev.id, patch);
    } else if (rec) {
      await S.remove('attendance', rec.id);
    }
    lastAction = null;
    A.log('delete', 'attendance', 'Undid fingerprint scan for ' + s.name + ' in class ' + classLabel() + ' on ' + F.date(state.date));
    U.toast('Last scan undone for ' + s.name, 'success');
    await refresh();
  }

  if (campusEl) campusEl.addEventListener('change', function () { state.campusId = campusEl.value; state.classId = ''; load(); });
  classEl.addEventListener('change', function () { state.classId = classEl.value; load(); });
  dateEl.addEventListener('change', function () { state.date = dateEl.value || today; load(); });

  load();
})();
