/* Class timings: start/end and late grace per class. The super admin controls
   who may edit through the permission matrix module "timings": admins edit
   their assigned campuses, teachers their own classes (when edit is on). */
(async function () {
  var role = document.body.dataset.role || 'admin';
  var session = await ED.shell.init({ role: role, active: 'timings' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, h = F.esc, A = ED.audit, D = ED.data;
  var ctx = await D.context(session);
  var canEdit = ctx.can('timings', 'edit');
  var d = await D.load(['classes', 'campuses', 'teachers', 'sessions']);

  function visibleClasses() {
    var list = ctx.isAdmin
      ? d.classes.filter(function (c) { return ctx.allowedCampusIds.indexOf(c.campusId) >= 0; })
      : ctx.currentClasses.slice(); /* assigned campus(es) + explicit classes, current batch */
    return list.sort(function (a, b) {
      return String(F.batchName(b.sessionId)).localeCompare(String(F.batchName(a.sessionId))) ||
        String(ctx.campusName(a.campusId)).localeCompare(String(ctx.campusName(b.campusId))) ||
        (parseInt(a.name, 10) || 0) - (parseInt(b.name, 10) || 0) ||
        String(a.section).localeCompare(String(b.section));
    });
  }
  function mayEdit(c) {
    if (!canEdit) return false;
    if (ctx.isSuper) return true;
    if (ctx.isAdmin) return ctx.allowedCampusIds.indexOf(c.campusId) >= 0;
    return ctx.viewClassIds.indexOf(c.id) >= 0;
  }
  function lateAfter(t) {
    var p = String(t.startTime).split(':'), m = (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0) + t.lateGraceMinutes;
    var hh = Math.floor(m / 60) % 24, mm = m % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  function rows() {
    return visibleClasses().map(function (c) {
      var t = D.classTiming(c, ctx.settings);
      return {
        id: c.id, c: c, label: 'Class ' + F.className(c), batch: F.batchName(c.sessionId),
        campus: ctx.campusName(c.campusId) || '-',
        teacher: (d.map.teachers[c.classTeacherId] || {}).name || 'Not assigned',
        start: t.startTime, end: t.endTime || '-', grace: t.lateGraceMinutes, late: lateAfter(t),
        own: !!(c.startTime || c.endTime)
      };
    });
  }

  document.getElementById('content').innerHTML =
    U.pageHead('Class timings', ctx.isAdmin
      ? 'Start, end and late-grace time for every class. Fingerprint check-in after start + grace is marked Late.'
      : 'Start, end and late-grace time for your classes. Fingerprint check-in after start + grace is marked Late.') +
    (canEdit ? '' : '<div class="callout warn" style="margin-bottom:var(--s3)"><span>Timings are view-only for you. The super admin controls editing in the permission matrix.</span></div>') +
    '<section class="card"><div id="tm-tbl"></div></section>';

  var tbl = U.table(document.getElementById('tm-tbl'), {
    rows: rows(), pageSize: 10,
    search: function (r) { return r.label + ' ' + r.campus + ' ' + r.teacher; },
    searchPlaceholder: 'Search classes',
    columns: [
      { key: 'label', label: 'Class', render: function (r) { return '<b style="font-weight:500">' + h(r.label) + '</b><div class="cell-sub">Batch ' + h(r.batch) + '</div>'; } },
      { key: 'campus', label: 'Campus', render: function (r) { return U.badge(r.campus, 'primary'); } },
      { key: 'teacher', label: 'Class teacher' },
      { key: 'start', label: 'Start' },
      { key: 'end', label: 'End' },
      { key: 'grace', label: 'Grace (min)', num: true },
      { key: 'late', label: 'Late after', render: function (r) { return U.badge(r.late, 'late'); } }
    ],
    actions: [
      { id: 'edit', label: 'Edit timings', icon: 'settings', show: function (r) { return mayEdit(r.c); }, onClick: editTiming }
    ],
    empty: { icon: 'timetable', title: 'No classes', message: 'Classes will appear here once they are created.' }
  });

  async function editTiming(r) {
    var c = r.c, t = D.classTiming(c, ctx.settings);
    var v = await U.form({
      title: 'Timings for Class ' + F.className(c) + ' (' + ctx.campusName(c.campusId) + ')',
      submitLabel: 'Save timings',
      value: { startTime: t.startTime, endTime: t.endTime || '14:00', lateGraceMinutes: t.lateGraceMinutes },
      fields: [
        { name: 'startTime', label: 'Class start time', type: 'time', required: true },
        { name: 'endTime', label: 'Class end time', type: 'time', required: true },
        { name: 'lateGraceMinutes', label: 'Late grace (minutes)', type: 'number', required: true,
          hint: 'Check-in after start + grace is marked Late on fingerprint attendance.' }
      ],
      validate: function (x) {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.startTime || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.endTime || '')) return 'Enter valid start and end times.';
        if (x.endTime <= x.startTime) return 'End time must be after start time.';
        var g = Number(x.lateGraceMinutes);
        if (!isFinite(g) || g < 0 || g > 120) return 'Grace must be between 0 and 120 minutes.';
        return null;
      }
    });
    if (!v) return;
    var patch = { startTime: v.startTime, endTime: v.endTime, lateGraceMinutes: Number(v.lateGraceMinutes) };
    await S.update('classes', c.id, patch);
    Object.assign(c, patch);
    A.log('update', 'timings', 'Class ' + F.className(c) + ' (' + ctx.campusName(c.campusId) + ') timings set to ' +
      patch.startTime + '-' + patch.endTime + ' with ' + patch.lateGraceMinutes + ' minutes late grace');
    U.toast('Timings saved for Class ' + F.className(c), 'success');
    tbl.setRows(rows(), true);
  }
})();
