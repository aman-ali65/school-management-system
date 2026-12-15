/* Shared data helpers: settings, lookups, access context, audit log, grading, notifications. */
(function () {
  var S = ED.storage, F = ED.fmt;

  var DEFAULTS = {
    schoolName: 'EduDesk Public School', address: '', phone: '', activeSessionId: 'ses-2026',
    attendanceThreshold: 75, passPercent: 40, schoolStartTime: '08:00', lateGraceMinutes: 15, lateFinePerDay: 20, absentDeductionDivisor: 26, lateDeduction: 200,
    permissions: { teacherCanAddStudents: false, teacherCanPublish: false, teacherCanMessage: true },
    whatsapp: { displayName: '', about: '', signature: '', useSignature: false, countryCode: '+92', delaySeconds: 3 },
    thermalWidth: 80
  };

  /* Permission-matrix modules. Ids match the sidebar menu ids in shell.js. */
  var MODULES = [
    ['dashboard', 'Dashboard'], ['classes', 'Classes and subjects'],
    ['timetable', 'Timetable'], ['timings', 'Class timings'], ['students', 'Students'], ['promotion', 'Promotion'], ['registration-links', 'Registration links'], ['teachers', 'Teachers'],
    ['attendance', 'Mark attendance'], ['fingerprint', 'Fingerprint attendance'], ['attendance-reports', 'Attendance reports'],
    ['results', 'Results'], ['award-sheet', 'Award sheet'], ['grading', 'Grading'], ['fees', 'Fees'], ['salary', 'Salary'],
    ['expenses', 'Expenses'], ['analytics', 'Analytics'], ['announcements', 'Announcements'],
    ['whatsapp', 'WhatsApp connection'], ['whatsapp-history', 'WhatsApp history'],
    ['settings', 'Settings'], ['audit-log', 'Audit log'], ['restore', 'Restore deleted'],
    ['backup', 'Backup'], ['users', 'Users'], ['permissions', 'Permissions']
  ];
  var ROLE_LABELS = { superadmin: 'Super Admin', admin: 'Admin', teacher: 'Teacher', student: 'Student', parent: 'Parent' };
  /* Default matrix. The super admin is not stored: always full access.
     Each entry: module -> [view, create, edit, delete]. Unlisted = no access. */
  var PERM_DEFAULTS = {
    admin: 'all-except-permissions',
    teacher: {
      dashboard: [1, 0, 0, 0], classes: [1, 0, 0, 0], timetable: [1, 0, 0, 0], timings: [1, 0, 1, 0],
      students: [1, 0, 0, 0], 'registration-links': [1, 1, 0, 0], attendance: [1, 1, 1, 0], fingerprint: [1, 1, 1, 0], 'attendance-reports': [1, 0, 0, 0],
      results: [1, 1, 1, 0], analytics: [1, 0, 0, 0], announcements: [1, 1, 1, 0]
    },
    student: {
      dashboard: [1, 0, 0, 0], timetable: [1, 0, 0, 0], timings: [1, 0, 0, 0],
      attendance: [1, 0, 0, 0], results: [1, 0, 0, 0], analytics: [1, 0, 0, 0],
      fees: [1, 0, 0, 0], announcements: [1, 0, 0, 0]
    },
    parent: {
      dashboard: [1, 0, 0, 0], timings: [1, 0, 0, 0], attendance: [1, 0, 0, 0], results: [1, 0, 0, 0],
      analytics: [1, 0, 0, 0], fees: [1, 0, 0, 0], announcements: [1, 0, 0, 0]
    }
  };
  function defaultRolePermissions() {
    var rows = [];
    ['admin', 'teacher', 'student', 'parent'].forEach(function (role) {
      MODULES.forEach(function (m) {
        var d = PERM_DEFAULTS[role];
        var v = d === 'all-except-permissions'
          ? (m[0] === 'permissions' || m[0] === 'users' ? [0, 0, 0, 0] : [1, 1, 1, 1])
          : (d[m[0]] || [0, 0, 0, 0]);
        rows.push({ id: 'rp-' + role + '-' + m[0], role: role, module: m[0],
          view: !!v[0], create: !!v[1], edit: !!v[2], delete: !!v[3] });
      });
    });
    return rows;
  }

  function settings() {
    return S.getObject('settings', {}).then(function (s) {
      return Object.assign({}, DEFAULTS, s, { permissions: Object.assign({}, DEFAULTS.permissions, s.permissions || {}), whatsapp: Object.assign({}, DEFAULTS.whatsapp, s.whatsapp || {}) });
    });
  }

  /* load(['students','classes']) -> { students:[...], classes:[...], map:{ students:{id:row}, ... } } */
  function load(cols) {
    return Promise.all(cols.map(function (c) { return S.getAll(c); })).then(function (res) {
      var out = { map: {} };
      cols.forEach(function (c, i) {
        out[c] = res[i];
        var m = {}; res[i].forEach(function (r) { m[r.id] = r; });
        out.map[c] = m;
      });
      return out;
    });
  }

  function initBatchMeta() {
    return Promise.all([settings(), S.getAll('sessions')]).then(function (r) {
      var names = {}; r[1].forEach(function (b) { names[b.id] = b.name; });
      F._batch = { active: r[0].activeSessionId, names: names };
      return F._batch;
    });
  }

  /* Who is logged in and what they may touch.
     - Super admin: every campus, may view "all" or one campus (topbar switcher).
     - Admin: only the campuses the super admin assigned; views one at a time.
       No assigned campus = no campus access (users.js requires a campus).
     - Teacher: assigned campus(es) from the teacher record (campusId/campusIds)
       plus any user-level campusIds. Narrow access (ctx.classes / classIds /
       canAccess / viewClasses) is only classes they teach or are class teacher
       of in the CURRENT batch -- an explicit assignment in another campus is
       honoured, but nothing else from that campus leaks. Broad campus scope
       (ctx.scopedClasses / currentClasses / inScope) is every class in an
       assigned campus plus those explicit classes, for lists like timings
       and timetable.
     - Student/parent: only their own / their children's enrollments.
     ctx.classes follows the selected campus for admin/super;
     ctx.allClasses always holds every class (name lookups only). */
  function context(session) {
    return Promise.all([settings(), S.getAll('classes'), S.getAll('assignments'), S.getAll('subjects'),
      S.getAll('sessions'), S.getAll('campuses'), S.getAll('rolePermissions'), S.getAll('users'),
      S.getAll('teachers'), S.getAll('students')]).then(function (r) {
      var st = r[0], classes = r[1], allAsg = r[2], subjects = r[3], batches = r[4];
      var campuses = r[5], permRows = r[6], users = r[7], teachers = r[8], students = r[9];
      /* refresh campus/identity fields from the user record so assignment
         changes apply without re-login, and old sessions keep working */
      var me = users.filter(function (u) { return u.id === session.userId; })[0];
      if (me) {
        session.campusIds = me.campusIds || session.campusIds || [];
        session.personId = me.personId || session.personId || null;
        session.cnic = me.cnic || session.cnic || '';
        session.teacherId = me.teacherId || session.teacherId || null;
      }
      var isSuper = session.role === 'superadmin';
      var isAdmin = isSuper || session.role === 'admin';
      var activeId = st.activeSessionId, names = {};
      batches.forEach(function (b) { names[b.id] = b.name; });
      F._batch = { active: activeId, names: names };
      var campusById = {}; campuses.forEach(function (c) { campusById[c.id] = c; });
      var allCampusIds = campuses.map(function (c) { return c.id; });

      var allowedCampusIds;
      if (isSuper) allowedCampusIds = allCampusIds.slice();
      else if (session.role === 'admin') {
        allowedCampusIds = (session.campusIds || []).filter(function (id) { return campusById[id]; });
      } else if (session.role === 'teacher') {
        var tch = teachers.filter(function (t) { return t.id === session.teacherId; })[0];
        allowedCampusIds = [];
        ((tch && tch.campusIds) || []).concat(tch && tch.campusId ? [tch.campusId] : [], session.campusIds || [])
          .forEach(function (id) { if (campusById[id] && allowedCampusIds.indexOf(id) < 0) allowedCampusIds.push(id); });
      } else allowedCampusIds = [];

      var stored = null;
      try { stored = localStorage.getItem('edudesk:campus'); } catch (e) {}
      var selectedCampusId;
      if (isSuper) selectedCampusId = (stored === 'all' || campusById[stored]) ? stored : 'all';
      else if (session.role === 'admin' || session.role === 'teacher')
        selectedCampusId = allowedCampusIds.indexOf(stored) >= 0 && session.role === 'admin' ? stored : (allowedCampusIds[0] || '');
      else selectedCampusId = 'all'; /* student/parent: own enrollments, campuses filled below */
      var inCampus = function (c) { return selectedCampusId === 'all' || c.campusId === selectedCampusId; };

      var isCurrent = function (c) { return !c.sessionId || c.sessionId === activeId; };
      var current = {}; classes.forEach(function (c) { if (isCurrent(c)) current[c.id] = true; });

      var mine, ids, ownIds = [];
      if (isAdmin) {
        var scoped = classes.filter(inCampus);
        ids = scoped.map(function (c) { return c.id; });
        mine = allAsg.filter(function (a) { return ids.indexOf(a.classId) >= 0; });
      } else if (session.role === 'teacher') {
        mine = allAsg.filter(function (a) { return a.teacherId === session.teacherId && current[a.classId]; });
        ownIds = classes.filter(function (c) { return c.classTeacherId === session.teacherId && isCurrent(c); }).map(function (c) { return c.id; });
        ids = mine.map(function (a) { return a.classId; }).concat(ownIds)
          .filter(function (x, i, a) { return a.indexOf(x) === i; });
      } else {
        /* student: own enrollments; parent: children sharing the father CNIC */
        var mineRows = students.filter(function (x) {
          if (session.role === 'student') return session.personId && (x.personId || x.id) === session.personId;
          if (session.role === 'parent') return session.cnic && F.digits(x.fatherCnic) === F.digits(session.cnic);
          return false;
        });
        ids = mineRows.map(function (x) { return x.classId; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
        mine = [];
        var seenC = {};
        mineRows.forEach(function (x) { if (x.campusId && !seenC[x.campusId]) { seenC[x.campusId] = 1; allowedCampusIds.push(x.campusId); } });
      }
      var viewIds = ids.slice();
      /* broad campus scope: assigned campuses + explicit classes (teacher);
         selected campus (admin/super); own enrollments (student/parent) */
      var scopedIds = session.role === 'teacher'
        ? classes.filter(function (c) { return allowedCampusIds.indexOf(c.campusId) >= 0 || ids.indexOf(c.id) >= 0; }).map(function (c) { return c.id; })
        : ids.slice();
      function byIds(list) { return classes.filter(function (c) { return list.indexOf(c.id) >= 0; }); }

      var permMap = {};
      permRows.forEach(function (p) { permMap[p.role + '|' + p.module] = p; });
      function can(module, action) {
        if (isSuper) return true;
        if (module === 'dashboard' && (!action || action === 'view')) return true;
        var row = permMap[session.role + '|' + module];
        return row ? !!row[action || 'view'] : false;
      }

      return {
        session: session, isAdmin: isAdmin, isSuper: isSuper, teacherId: session.teacherId,
        settings: st, activeId: activeId, batches: batches,
        campuses: campuses.filter(function (c) { return allowedCampusIds.indexOf(c.id) >= 0; }),
        allCampuses: campuses, allowedCampusIds: allowedCampusIds, selectedCampusId: selectedCampusId,
        campusName: function (id) { return (campusById[id] || {}).name || ''; },
        can: can,
        inSelectedCampus: function (campusId) { return selectedCampusId === 'all' || campusId === selectedCampusId; },
        inAllowedCampus: function (campusId) { return isSuper || allowedCampusIds.indexOf(campusId) >= 0; },
        classes: byIds(ids), allClasses: classes,
        scopedClasses: byIds(scopedIds), scopedClassIds: scopedIds,
        inScope: function (classId) { return scopedIds.indexOf(classId) >= 0; },
        currentClasses: byIds(scopedIds).filter(isCurrent),
        subjects: subjects, assignments: mine, classIds: ids,
        viewClasses: byIds(viewIds), viewClassIds: viewIds,
        canAccess: function (classId) { return ids.indexOf(classId) >= 0; },
        canView: function (classId) { return viewIds.indexOf(classId) >= 0; },
        isClassTeacherOf: function (classId) { return ownIds.indexOf(classId) >= 0; },
        teachesSubject: function (classId, subjectId) { return isAdmin || mine.some(function (a) { return a.classId === classId && a.subjectId === subjectId; }); },
        subjectsFor: function (classId) {
          var seen = {};
          return mine.filter(function (a) { return a.classId === classId; }).map(function (a) { return a.subjectId; })
            .filter(function (id) { if (seen[id]) return false; seen[id] = 1; return true; })
            .map(function (id) { return subjects.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean);
        }
      };
    });
  }

  /* ---------- batches (dynamic) and classes inside a batch ---------- */
  function normBatch(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function batchYear(s) { var m = String(s || '').match(/(19|20)\d{2}/); return m ? m[0] : ''; }
  /* Finds the batch with this name, or creates it. Asks first when a batch of the same year exists under another spelling. */
  function resolveBatch(name) {
    name = String(name || '').trim();
    if (!name) return Promise.resolve(null);
    return S.getAll('sessions').then(function (list) {
      var n = normBatch(name), exact = list.filter(function (b) { return normBatch(b.name) === n; })[0];
      if (exact) return exact;
      var y = batchYear(name), near = y ? list.filter(function (b) { return batchYear(b.name) === y; })[0] : null;
      function create() { return S.insert('sessions', { name: name, startDate: '', endDate: '', isActive: false }).then(function (b) { F._batch && (F._batch.names[b.id] = b.name); return b; }); }
      if (!near) return create();
      return ED.ui.modal({ title: 'Use the existing batch ' + near.name + '?', body: '<p>You typed <b>' + F.esc(name) + '</b>. A batch named <b>' + F.esc(near.name) + '</b> already exists for the same year.</p>',
        actions: [{ label: 'Cancel', variant: 'secondary', value: null }, { label: 'Create "' + name + '" as a new batch', variant: 'secondary', value: 'new' }, { label: 'Use ' + near.name, variant: 'primary', value: 'use' }] })
        .then(function (v) { if (v === 'use') return near; if (v === 'new') return create(); return undefined; });
    });
  }
  function parseClassLabel(label) {
    var t = String(label || '').trim(), m = t.match(/^(\d{1,2})\s*[-\s]?\s*([A-Za-z]\w*)$/) || t.match(/^([A-Za-z]+)\s*[-\s]\s*(\w+)$/);
    return m ? { name: m[1], section: m[2].toUpperCase() } : null;
  }
  /* Finds class "10-A" inside the batch (and campus, when given), or creates it.
     New classes land in the campus selected in the topbar switcher when there is one. */
  function resolveClass(batchId, label, campusId) {
    var p = parseClassLabel(label);
    if (!p) return Promise.resolve(null);
    if (!campusId) {
      try { var sel = localStorage.getItem('edudesk:campus'); if (sel && sel !== 'all') campusId = sel; } catch (e) {}
    }
    return S.getAll('classes').then(function (list) {
      var same = list.filter(function (c) { return c.sessionId === batchId && c.name.toLowerCase() === p.name.toLowerCase() && c.section.toLowerCase() === p.section.toLowerCase(); });
      var f = (campusId && same.filter(function (c) { return c.campusId === campusId; })[0]) || (!campusId && same[0]) || null;
      if (f) return f;
      return S.getAll('campuses').then(function (camps) {
        return S.insert('classes', { name: p.name, section: p.section, classTeacherId: '', sessionId: batchId,
          campusId: campusId || (camps[0] && camps[0].id) || '' });
      });
    });
  }
  /* finds an existing child by B-form (exact) or by father CNIC (may be several siblings) */
  function lookupPerson(o) {
    return S.getAll('students').then(function (rows) {
      var by = {}; rows.forEach(function (r) { var k = r.personId || r.id; (by[k] = by[k] || []).push(r); });
      var persons = Object.keys(by).map(function (k) { return { personId: k, rows: by[k].sort(function (a, b) { return F.batchName(b.sessionId).localeCompare(F.batchName(a.sessionId)) || String(b.createdAt).localeCompare(String(a.createdAt)); }) }; });
      var b = F.digits(o.bForm), c = F.digits(o.fatherCnic);
      return {
        exact: b.length === 13 ? persons.filter(function (p) { return p.rows.some(function (r) { return F.digits(r.bForm) === b; }); })[0] || null : null,
        siblings: c.length === 13 ? persons.filter(function (p) { return p.rows.some(function (r) { return F.digits(r.fatherCnic) === c; }); }) : []
      };
    });
  }

  function log(action, entity, summary) {
    var s = ED.auth.session(), camp = '';
    try { camp = localStorage.getItem('edudesk:campus') || ''; } catch (e) {}
    /* campus of the action: the campus selected in the topbar, else the
       only campus assigned to this user (e.g. a one-campus admin) */
    var campusId = camp && camp !== 'all' ? camp
      : (s && s.campusIds && s.campusIds.length === 1 ? s.campusIds[0] : '');
    var campusName = '';
    if (campusId) {
      var row = S._readList('campuses').filter(function (c) { return c.id === campusId; })[0];
      campusName = row ? row.name : '';
    }
    return S.insert('auditLog', { userId: s ? s.userId : null, userName: s ? s.name : 'System', role: s ? s.role : '', action: action, entity: entity, summary: summary, campusId: campusId, campusName: campusName, at: new Date().toISOString() });
  }

  /* Fingerprint status from check-in / check-out times.
     - check-out within 3 hours of check-in  -> LV (left early), overrides all
     - late check-in (after school start + grace, local time) -> L,
       even when the student stayed more than 3 hours
     - otherwise -> P. No check-out yet: late ? L : P. */

  /* Effective timing for a class: its own start/end/grace when set, else the
     school-wide default from Settings. */
  function classTiming(cls, settings) {
    var st = settings || {};
    var grace = cls && cls.lateGraceMinutes !== undefined && cls.lateGraceMinutes !== null && cls.lateGraceMinutes !== ''
      ? Number(cls.lateGraceMinutes) : Number(st.lateGraceMinutes);
    if (!isFinite(grace) || grace < 0) grace = 15;
    return {
      startTime: (cls && cls.startTime) || st.schoolStartTime || '08:00',
      endTime: (cls && cls.endTime) || '',
      lateGraceMinutes: grace
    };
  }
  function timingSettings(cls, settings) {
    var t = classTiming(cls, settings);
    return { schoolStartTime: t.startTime, lateGraceMinutes: t.lateGraceMinutes };
  }

  function fingerprintStatus(checkInISO, checkOutISO, settings) {
    if (!checkInISO) return null;
    var st = settings || {}, parts = String(st.schoolStartTime || '08:00').split(':');
    var startMin = (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
    var grace = Number(st.lateGraceMinutes);
    if (!isFinite(grace) || grace < 0) grace = 15;
    var ci = new Date(checkInISO);
    if (isNaN(ci.getTime())) return null;
    var late = ci.getHours() * 60 + ci.getMinutes() > startMin + grace;
    if (checkOutISO) {
      var co = new Date(checkOutISO);
      if (!isNaN(co.getTime()) && co.getTime() - ci.getTime() <= 3 * 60 * 60 * 1000) return 'LV';
    }
    return late ? 'L' : 'P';
  }

  function gradeFor(percent, scale) {
    var sorted = scale.slice().sort(function (a, b) { return b.minPercent - a.minPercent; });
    for (var i = 0; i < sorted.length; i++) if (percent >= sorted[i].minPercent) return sorted[i].grade;
    return sorted.length ? sorted[sorted.length - 1].grade : '-';
  }

  /* attendance percentage: Present and Late count as attended, Leave is left out */
  function attPct(records) {
    var den = records.filter(function (a) { return a.status !== 'LV'; }).length;
    if (!den) return null;
    return records.filter(function (a) { return a.status === 'P' || a.status === 'L'; }).length / den * 100;
  }
  function isSunday(iso) { return F.dow(iso) === 0; }

  var GENERAL_ID = 'general';
  function subjectName(map, id) { return id === GENERAL_ID ? 'General' : (map[id] || {}).name || '(deleted)'; }

  /* Attendance is taken once a day per class (not subject-wise): the classes
     with no attendance records at all on a date. Sundays and holidays have
     no attendance, so nothing is pending then.
     pendingClasses(date, classes, attendance, holidays) -> [{ classId }] */
  function pendingClasses(date, classes, attendance, holidays) {
    if (F.dow(date) === 0 || (holidays || []).some(function (h) { return h.date === date; })) return [];
    var done = {}; (attendance || []).forEach(function (a) { if (a.date === date) done[a.classId] = 1; });
    return (classes || []).filter(function (c) { return !done[c.id]; })
      .map(function (c) { return { classId: c.id }; });
  }
  /* old name kept as an alias so any page still importing it gets daily pending */
  var pendingLessons = pendingClasses;

  function invoiceBalance(inv) { return Math.max(0, inv.total - inv.paid); }
  function invoiceStatus(inv) { return inv.paid >= inv.total ? 'paid' : inv.paid > 0 ? 'partial' : 'unpaid'; }

  function phoneOk(p) { var d = String(p || '').replace(/\D/g, ''); return d.length >= 10 && d.length <= 15; }

  function classOptions(ctx) { return ctx.classes.map(function (c) { return { value: c.id, label: F.className(c) }; }); }

  /* bell notifications, relative links so they work from /admin and /teacher */
  function notifications(ctx) {
    var today = F.today();
    return load(['attendance', 'exams', 'feeInvoices', 'holidays', 'classes']).then(function (d) {
      var items = [];
      /* one pending item per class: current batch, inside this user's scope
         (admin/super: selected campus, teacher: own classes) */
      var scope = ctx.isAdmin ? ctx.currentClasses
        : ctx.viewClasses.filter(function (c) { return !c.sessionId || c.sessionId === ctx.activeId; });
      pendingClasses(today, scope, d.attendance, d.holidays).forEach(function (l) {
        var cls = d.map.classes[l.classId];
        var where = ctx.campuses && ctx.campuses.length > 1 && cls && cls.campusId ? ' (' + ctx.campusName(cls.campusId) + ')' : '';
        items.push({ icon: 'attendance', text: 'Attendance pending for class ' + F.className(cls) + where, href: 'attendance.html?class=' + l.classId });
      });
      d.exams.forEach(function (e) {
        if (!ctx.canAccess(e.classId)) return;
        if (e.status === 'extracted') items.push({ icon: 'results', text: e.name + ' is waiting for verification', href: 'results.html#exam=' + e.id });
        else if (ctx.isAdmin && e.status === 'verified') items.push({ icon: 'results', text: e.name + ' is verified and ready to publish', href: 'results.html#exam=' + e.id });
      });
      if (ctx.isAdmin) {
        var late = d.feeInvoices.filter(function (i) { return i.dueDate < today && invoiceBalance(i) > 0; }).length;
        if (late) items.push({ icon: 'fees', text: late + ' fee invoices are overdue', href: 'fees.html' });
      }
      return items;
    });
  }

  window.ED = window.ED || {};
  ED.data = {
    initBatchMeta: initBatchMeta, resolveBatch: resolveBatch, resolveClass: resolveClass, parseClassLabel: parseClassLabel, lookupPerson: lookupPerson, normBatch: normBatch,
    DEFAULTS: DEFAULTS, MODULES: MODULES, ROLE_LABELS: ROLE_LABELS, defaultRolePermissions: defaultRolePermissions, settings: settings, load: load, context: context, gradeFor: gradeFor, attPct: attPct, isSunday: isSunday,
    invoiceBalance: invoiceBalance, GENERAL_ID: GENERAL_ID, subjectName: subjectName, pendingClasses: pendingClasses, pendingLessons: pendingLessons, fingerprintStatus: fingerprintStatus, classTiming: classTiming, timingSettings: timingSettings, invoiceStatus: invoiceStatus, phoneOk: phoneOk, classOptions: classOptions, notifications: notifications
  };
  ED.audit = { log: log };
})();
