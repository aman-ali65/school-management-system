(async function () {
  var session = await ED.shell.init({ role: 'teacher', active: 'dashboard' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, I = ED.icons, h = F.esc, D = ED.data;
  var today = F.today();
  var ctx = await D.context(session);
  var d = await D.load(['students', 'attendance', 'exams', 'subjects', 'announcements', 'holidays']);
  var cname = {}; ctx.allClasses.forEach(function (c) { cname[c.id] = F.className(c); });
  var sname = function (id) { return D.subjectName(d.map.subjects, id); };
  var noClass = D.isSunday(today) || d.holidays.some(function (x) { return x.date === today; });

  /* daily attendance for my own classes (viewClasses, current batch) */
  var myClasses = ctx.viewClasses.filter(function (c) { return !c.sessionId || c.sessionId === ctx.activeId; });
  var att = d.attendance.filter(function (a) { return a.date === today && ctx.canView(a.classId); });
  var attByClass = {}; att.forEach(function (a) { (attByClass[a.classId] = attByClass[a.classId] || []).push(a); });
  var pendingIds = {};
  (noClass ? [] : D.pendingClasses(today, myClasses, att, d.holidays)).forEach(function (x) { pendingIds[x.classId] = 1; });
  var myStudents = d.students.filter(function (s) { return ctx.canView(s.classId) && s.status === 'active'; });
  var toMark = Object.keys(pendingIds).length;
  var stuById = {}; d.students.forEach(function (s) { stuById[s.id] = s; });
  var absentIds = att.filter(function (a) { return a.status === 'A'; }).map(function (a) { return a.studentId; })
    .filter(function (x, i, a) { return a.indexOf(x) === i && stuById[x]; });
  var myExams = d.exams.filter(function (e) { return ctx.canAccess(e.classId) && ctx.teachesSubject(e.classId, e.subjectId) && (e.status === 'pending' || e.status === 'extracted'); });
  var news = d.announcements.filter(function (a) { return a.audience === 'all' || ctx.canView(a.audience) || ctx.allowedCampusIds.indexOf(a.audience) >= 0; }).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); }).slice(0, 4);

  var classRows = myClasses.map(function (c) {
    var recs = attByClass[c.id] || [], pend = !!pendingIds[c.id];
    var last = recs.slice().sort(function (a, b) { return String(b.markedAt || '').localeCompare(String(a.markedAt || '')); })[0];
    return '<li class="list-item"><div><div class="list-title">Class ' + h(cname[c.id]) + '</div><div class="list-sub">' +
      (noClass ? 'Holiday today' : recs.length ? 'Marked' + (last && last.markedAt ? ' at ' + F.time(last.markedAt) : '') + (D.attPct(recs) === null ? '' : ' | ' + F.pct(D.attPct(recs)) + ' attended') : 'Attendance pending for today') + '</div></div>' +
      '<div class="row">' + U.badge(noClass ? 'Holiday' : recs.length ? 'Marked' : 'Pending', recs.length ? 'present' : pend ? 'late' : '') +
      '<a class="btn btn-secondary btn-sm" href="attendance.html?class=' + c.id + '">' + (pend ? 'Mark' : 'View') + '</a></div></li>';
  }).join('');

  /* class teacher: read-only summary of the whole class today */
  var own = ctx.viewClasses.filter(function (c) { return ctx.isClassTeacherOf(c.id) && (!c.sessionId || c.sessionId === ctx.activeId); });
  var ownCards = own.map(function (c) {
    var recs = d.attendance.filter(function (a) { return a.date === today && a.classId === c.id; });
    var pc = D.attPct(recs);
    return '<li class="list-item"><div><div class="list-title">Class ' + h(F.className(c)) + ' (you are the class teacher)</div><div class="list-sub">' + (recs.length ? 'Attendance marked for today' : 'No attendance marked yet') + (pc === null ? '' : ' | ' + F.pct(pc) + ' attended') + '</div></div><a class="btn btn-secondary btn-sm" href="attendance.html?class=' + c.id + '">Open attendance</a></li>';
  }).join('');

  /* prominent campus banner: teacher, campus and classes */
  var myCampus = ctx.campuses.map(function (c) { return c.name; }).join(', ') ||
    (myClasses[0] ? ctx.campusName(myClasses[0].campusId) : '');
  var banner = 'Teacher' + (myCampus ? ' — ' + myCampus + ' campus' : '') +
    (myClasses.length ? ' | Classes: ' + myClasses.map(function (c) { return F.className(c); }).join(', ') : '');

  document.getElementById('content').innerHTML =
    U.pageHead(F.greeting() + ', ' + session.name.split(' ')[0], F.date(today)) +
    '<div class="callout" style="margin-bottom:var(--s3)">' + I.svg('school', 18) + '<span><b>' + h(banner) + '</b></span></div>' +
    '<section class="grid-stats">' +
      U.stat('My classes', myClasses.length, 'Assigned this session', '', 'attendance.html') +
      U.stat('My students', myStudents.length, 'In my classes', '', 'students.html') +
      U.stat('Attendance to mark', toMark, noClass ? 'Holiday today' : toMark ? 'Classes waiting today' : 'All done for today', toMark ? 'bad' : 'good', 'attendance.html') +
      U.stat('Absent today', absentIds.length, 'Students absent today', absentIds.length ? 'bad' : 'good') +
      U.stat('Results to finish', myExams.length, 'Pending or needing verification', myExams.length ? 'bad' : 'good', 'results.html') +
    '</section>' +
    '<div class="grid-2">' +
      '<section class="card"><div class="card-head"><h3>My classes today</h3></div><div class="card-body">' + (classRows ? '<ul class="list">' + classRows + '</ul>' : U.empty('classes', 'No classes assigned', 'Ask the admin to assign you a class.')) + '</div></section>' +
      '<section class="card"><div class="card-head"><h3>Absent today</h3>' + (absentIds.length ? '<button type="button" class="btn btn-whatsapp btn-sm" id="msg-absent">' + I.svg('whatsapp', 16) + 'Send alerts</button>' : '') + '</div><div class="card-body">' +
        (absentIds.length ? '<ul class="list">' + absentIds.map(function (id) { var s = stuById[id]; return '<li class="list-item"><div><div class="list-title">' + h(s.name) + '</div><div class="list-sub">Class ' + h(cname[s.classId]) + ' | Absent today</div></div>' + U.badge('Absent', 'absent') + '</li>'; }).join('') + '</ul>' : U.empty('check', 'No absentees today', 'Nobody marked so far is absent.')) + '</div></section>' +
    '</div>' +
    (ownCards ? '<section class="card"><div class="card-head"><h3>My class as class teacher</h3></div><div class="card-body"><ul class="list">' + ownCards + '</ul></div></section>' : '') +
    '<div class="grid-2">' +
      '<section class="card"><div class="card-head"><h3>Results to finish</h3></div><div class="card-body">' + (myExams.length ? '<ul class="list">' + myExams.map(function (e) { return '<li class="list-item"><div><div class="list-title">' + h(e.name) + ' | ' + h(cname[e.classId]) + ' | ' + h(sname(e.subjectId)) + '</div><div class="list-sub">' + (e.status === 'extracted' ? 'Extracted, please verify' : 'No marks entered yet') + '</div></div><a class="btn btn-secondary btn-sm" href="results.html#exam=' + e.id + '">Open</a></li>'; }).join('') + '</ul>' : U.empty('results', 'Nothing pending', '')) + '</div></section>' +
      '<section class="card"><div class="card-head"><h3>Announcements</h3><a class="small" href="announcements.html">View all</a></div><div class="card-body">' + (news.length ? '<ul class="list">' + news.map(function (a) { return '<li class="list-item"><div><div class="list-title">' + h(a.title) + '</div><div class="list-sub">' + h(a.createdByName) + ' | ' + F.date(a.createdAt) + '</div></div></li>'; }).join('') + '</ul>' : U.empty('announce', 'No announcements', 'Notices will appear here.')) + '</div></section>' +
    '</div>';

  var btn = document.getElementById('msg-absent');
  if (btn) btn.addEventListener('click', function () {
    if (!ctx.settings.permissions.teacherCanMessage) return U.toast('The admin has turned off parent messages for teachers.', 'info');
    ED.wa.openModal({ students: absentIds.map(function (id) { return stuById[id]; }), type: 'absent', text: 'Assalam o Alaikum {parent}, {student} ({class}) was absent from school on {date}. - {school}', vars: function () { return { date: F.date(today) }; } });
  });
})();
