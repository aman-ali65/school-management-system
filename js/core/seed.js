/* Demo data so every screen has something to show.
   Logins:  super@edudesk.pk / super123 (super admin, all campuses)
            admin@edudesk.pk / admin123 (Senior Boys), sg@edudesk.pk (Senior Girls),
            jb@edudesk.pk (Junior Boys), jg@edudesk.pk (Junior Girls) - one admin per campus
            teacher@edudesk.pk / teacher123
            student@edudesk.pk / student123
            parent: father's CNIC / parent123 (four children, one in each campus)

   Model: every row in "students" is an ENROLLMENT (one child in one batch and one class).
   The same child in two batches has two rows with the same personId, so nothing is lost when a child moves up. */
(function () {
  var VERSION = '5';
  var CAMPUSES = [
    { id: 'cmp-sb', name: 'Senior Boys' }, { id: 'cmp-jb', name: 'Junior Boys' },
    { id: 'cmp-sg', name: 'Senior Girls' }, { id: 'cmp-jg', name: 'Junior Girls' }
  ];
  var FLAG = 'edudesk:seeded';

  var NAMES = [
    'Ali Raza', 'Sara Khan', 'Hamza Ali', 'Zainab Noor', 'Usman Tariq', 'Hira Fatima', 'Ahmed Bilal', 'Maryam Iqbal',
    'Danish Ahmad', 'Areeba Shah', 'Faizan Malik', 'Noor Fatima', 'Talha Mehmood', 'Iqra Aslam', 'Saad Hussain', 'Laiba Zahid',
    'Rayyan Javed', 'Mehak Siddiqui', 'Hassan Raza', 'Anum Tahir', 'Shayan Butt', 'Rida Naveed', 'Owais Qureshi', 'Eman Farooq',
    'Bilal Sheikh', 'Amna Yousaf', 'Kamran Akbar', 'Sidra Bashir', 'Waqas Hameed', 'Nimra Ejaz', 'Arslan Gul', 'Fiza Rehman'
  ];

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function build() {
    var S = ED.storage, F = ED.fmt, hash = ED.auth.hash, R = rng(2026);
    var today = F.today(), thisMonth = F.monthKey(today), lastMonth = F.prevMonth(thisMonth);
    var nowIso = new Date().toISOString();
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    var data = {};
    function put(col, arr) { data[col] = arr.map(function (r) { return Object.assign({ createdAt: nowIso, updatedAt: nowIso }, r); }); }

    /* ---- batches (dynamic list; the newest running one is "current") ---- */
    put('sessions', [{ id: 'ses-2025', name: '2025', startDate: '', endDate: '', isActive: false }, { id: 'ses-2026', name: '2026', startDate: '', endDate: '', isActive: true }]);
    var subjects = ['English', 'Urdu', 'Mathematics', 'Physics', 'Chemistry', 'Computer Science', 'Islamiat'];
    put('subjects', subjects.map(function (n, i) { return { id: 'sub-' + (i + 1), name: n, code: n.slice(0, 3).toUpperCase() }; }));
    put('campuses', CAMPUSES);
    put('rolePermissions', ED.data.defaultRolePermissions());
    var teachers = [
      { id: 'tch-1', name: 'Bilal Ahmed', phone: '+92 300 1111111', email: 'teacher@edudesk.pk', qualification: 'MSc Mathematics', joiningDate: '2022-08-01', baseSalary: 60000, status: 'active' },
      { id: 'tch-2', name: 'Ayesha Malik', phone: '+92 300 2222222', email: 'ayesha@edudesk.pk', qualification: 'MA English', joiningDate: '2021-04-15', baseSalary: 55000, status: 'active' },
      { id: 'tch-3', name: 'Sana Rauf', phone: '+92 300 3333333', email: 'sana@edudesk.pk', qualification: 'BS Computer Science', joiningDate: '2023-01-10', baseSalary: 58000, status: 'active' },
      { id: 'tch-4', name: 'Imran Shah', phone: '+92 300 4444444', email: 'imran@edudesk.pk', qualification: 'MSc Physics', joiningDate: '2022-02-01', baseSalary: 52000, status: 'active' },
      { id: 'tch-5', name: 'Fatima Zahra', phone: '+92 300 5555555', email: 'fatima@edudesk.pk', qualification: 'MA Urdu', joiningDate: '2023-08-15', baseSalary: 50000, status: 'active' }
    ];
    var teacherCampus = { 'tch-1': 'cmp-sb', 'tch-2': 'cmp-sg', 'tch-3': 'cmp-sb', 'tch-4': 'cmp-jb', 'tch-5': 'cmp-jg' };
    teachers.forEach(function (t) { t.campusId = teacherCampus[t.id]; });
    put('teachers', teachers.map(function (t, i) { return Object.assign({ canEditProfile: i === 1 }, t); }));

    var classes26 = [
      { id: 'cls-9a', name: '9', section: 'A', classTeacherId: 'tch-1', sessionId: 'ses-2026', campusId: 'cmp-sb' },
      { id: 'cls-9b', name: '9', section: 'B', classTeacherId: 'tch-2', sessionId: 'ses-2026', campusId: 'cmp-sg' },
      { id: 'cls-10a', name: '10', section: 'A', classTeacherId: 'tch-3', sessionId: 'ses-2026', campusId: 'cmp-sb' },
      { id: 'cls-6a', name: '6', section: 'A', classTeacherId: 'tch-4', sessionId: 'ses-2026', campusId: 'cmp-jb' },
      { id: 'cls-6b', name: '6', section: 'B', classTeacherId: 'tch-5', sessionId: 'ses-2026', campusId: 'cmp-jg' }
    ];
    var classes25 = [
      { id: 'cls25-9a', name: '9', section: 'A', classTeacherId: 'tch-1', sessionId: 'ses-2025', campusId: 'cmp-sb' },
      { id: 'cls25-9b', name: '9', section: 'B', classTeacherId: 'tch-2', sessionId: 'ses-2025', campusId: 'cmp-sg' }
    ];
    var classCampus = {}; classes25.concat(classes26).forEach(function (c) { classCampus[c.id] = c.campusId; });
    var classes = classes25.concat(classes26);
    classes.forEach(function (c) {
      var junior = c.campusId === 'cmp-jb' || c.campusId === 'cmp-jg';
      c.startTime = junior ? '08:30' : '08:00';
      c.endTime = junior ? '13:30' : '14:00';
      c.lateGraceMinutes = 15;
    });
    put('classes', classes);

    var mkAsg = function (list, prefix, ses) { return list.map(function (a, i) { return { id: prefix + (i + 1), teacherId: a[0], classId: a[1], subjectId: a[2], sessionId: ses }; }); };
    /* assignments stay inside each teacher's own campus: a Senior Boys
       teacher must not see Senior Girls classes (and vice versa) */
    var asg26 = mkAsg([
      ['tch-1', 'cls-9a', 'sub-3'], ['tch-1', 'cls-10a', 'sub-3'], ['tch-1', 'cls-9a', 'sub-4'], ['tch-1', 'cls-10a', 'sub-4'],
      ['tch-2', 'cls-9b', 'sub-2'], ['tch-2', 'cls-9b', 'sub-1'], ['tch-2', 'cls-9b', 'sub-3'],
      ['tch-3', 'cls-9a', 'sub-6'], ['tch-3', 'cls-10a', 'sub-6'], ['tch-3', 'cls-9a', 'sub-5'],
      ['tch-4', 'cls-6a', 'sub-3'], ['tch-4', 'cls-6a', 'sub-1'], ['tch-4', 'cls-6a', 'sub-6'],
      ['tch-5', 'cls-6b', 'sub-1'], ['tch-5', 'cls-6b', 'sub-2'], ['tch-5', 'cls-6b', 'sub-3']
    ], 'asg-', 'ses-2026');
    var asg25 = mkAsg([['tch-1', 'cls25-9a', 'sub-3'], ['tch-1', 'cls25-9a', 'sub-4'], ['tch-2', 'cls25-9b', 'sub-2'], ['tch-2', 'cls25-9b', 'sub-1']], 'asg25-', 'ses-2025');
    put('assignments', asg25.concat(asg26));
    /* father CNIC of per-1 (Ali Raza, 9-A Senior Boys); his siblings are in
       9-B Senior Girls, 6-A Junior Boys and 6-B Junior Girls, so the demo
       parent sees four children, one in each campus */
    var demoParentCnic = '35202-' + String(1000000 + 7919).slice(0, 7) + '-2';
    put('users', [
      { id: 'usr-super', name: 'Super Admin', email: 'super@edudesk.pk', passwordHash: hash('super123'), role: 'superadmin', status: 'active' },
      { id: 'usr-admin', name: 'Senior Boys Admin', email: 'admin@edudesk.pk', passwordHash: hash('admin123'), role: 'admin', campusIds: ['cmp-sb'], status: 'active' },
      { id: 'usr-admin-sg', name: 'Senior Girls Admin', email: 'sg@edudesk.pk', passwordHash: hash('admin123'), role: 'admin', campusIds: ['cmp-sg'], status: 'active' },
      { id: 'usr-admin-jb', name: 'Junior Boys Admin', email: 'jb@edudesk.pk', passwordHash: hash('admin123'), role: 'admin', campusIds: ['cmp-jb'], status: 'active' },
      { id: 'usr-admin-jg', name: 'Junior Girls Admin', email: 'jg@edudesk.pk', passwordHash: hash('admin123'), role: 'admin', campusIds: ['cmp-jg'], status: 'active' },
      { id: 'usr-student', name: 'Ali Raza', email: 'student@edudesk.pk', passwordHash: hash('student123'), role: 'student', personId: 'per-1', status: 'active' },
      { id: 'usr-parent', name: 'Mr. Raza', email: '', cnic: demoParentCnic, passwordHash: hash('parent123'), role: 'parent', status: 'active' }
    ].concat(teachers.map(function (t, i) { return { id: 'usr-' + (i + 1), name: t.name, email: t.email, passwordHash: hash('teacher123'), role: 'teacher', teacherId: t.id, status: 'active' }; })));
    put('feePlans', [{ id: 'fp-0', name: 'Standard', discountPercent: 0 }, { id: 'fp-1', name: 'Sibling concession', discountPercent: 10 }, { id: 'fp-2', name: 'Scholarship', discountPercent: 25 }]);

    /* ---- children (persons) and their enrollments ---- */
    var persons = NAMES.map(function (nm, i) {
      var n = i + 1;
      return { personId: 'per-' + n, name: nm, gender: n % 2 ? 'male' : 'female', parentName: 'Mr. ' + nm.split(' ')[1],
        fatherCnic: '35202-' + String(1000000 + n * 7919).slice(0, 7) + '-' + (n % 9 + 1), bForm: n % 3 === 0 ? '' : '35202-' + String(2000000 + n * 104729).slice(0, 7) + '-' + (n % 9 + 1),
        parentWhatsapp: '+92 3' + (10 + n) + ' 55' + String(1000 + n * 7), dob: (2010 - (n > 16 ? 1 : 0)) + '-' + pad(1 + (n % 12)) + '-' + pad(1 + (n % 27)), address: 'House ' + (10 + n) + ', Model Town, Lahore',
        feePlanId: n === 3 ? 'fp-1' : n === 10 ? 'fp-2' : 'fp-0' };
    });
    var JUNIOR = ['Hassan Sheikh', 'Mahnoor Aslam', 'Aliyan Tariq', 'Zoya Khan', 'Subhan Malik',
      'Ayesha Raza', 'Fatima Noor', 'Hafsa Iqbal', 'Maryam Shah', 'Eshal Fatima'];
    JUNIOR.forEach(function (nm, i) {
      var n = 33 + i;
      persons.push({ personId: 'per-' + n, name: nm, gender: i < 5 ? 'male' : 'female', parentName: 'Mr. ' + nm.split(' ')[1],
        fatherCnic: '35202-' + String(1000000 + n * 7919).slice(0, 7) + '-' + (n % 9 + 1), bForm: '35202-' + String(2000000 + n * 104729).slice(0, 7) + '-' + (n % 9 + 1),
        parentWhatsapp: '+92 3' + (10 + (n % 40)) + ' 55' + String(1000 + n * 7), dob: '2013-' + pad(1 + (n % 12)) + '-' + pad(1 + (n % 27)),
        address: 'House ' + (10 + n) + ', Model Town, Lahore', feePlanId: 'fp-0' });
    });
    /* Demo parent's four children, one per campus, all sharing the father CNIC:
       Ali Raza 9-A Senior Boys, Mahnoor Raza 9-B Senior Girls,
       Usman Raza 6-A Junior Boys, Ayesha Raza 6-B Junior Girls */
    [['Mahnoor Raza', 'female', '2010-05-14'], ['Usman Raza', 'male', '2013-09-02']].forEach(function (x, i) {
      var n = 43 + i;
      persons.push({ personId: 'per-' + n, name: x[0], gender: x[1], parentName: persons[0].parentName,
        fatherCnic: persons[0].fatherCnic, bForm: '35202-' + String(2000000 + n * 104729).slice(0, 7) + '-' + (n % 9 + 1),
        parentWhatsapp: persons[0].parentWhatsapp, dob: x[2],
        address: persons[0].address, feePlanId: 'fp-1' });
    });
    persons[37].fatherCnic = persons[0].fatherCnic;
    persons[37].parentName = persons[0].parentName;
    persons[37].parentWhatsapp = persons[0].parentWhatsapp;
    persons[37].feePlanId = 'fp-1';
    function enroll(id, p, classId, sessionId, roll) {
      return Object.assign({}, p, { id: id, classId: classId, sessionId: sessionId, campusId: classCampus[classId] || '', rollNo: pad(roll), status: 'active', admissionDate: sessionId === 'ses-2025' ? '2025-04-01' : '2026-04-01' });
    }
    var students26 = [], students25 = [];
    for (var i = 0; i < 8; i++) {
      students26.push(enroll('stu-' + (i + 1), persons[i], 'cls-9a', 'ses-2026', i + 1));              /* new admissions, 9-A */
      students26.push(enroll('stu-' + (i + 9), persons[i + 8], 'cls-9b', 'ses-2026', i + 1));          /* new admissions, 9-B */
      students26.push(enroll('stu-' + (i + 17), persons[i + 16], 'cls-10a', 'ses-2026', i + 1));       /* moved up from 9-A (2025) */
      students25.push(enroll('stu25-' + (i + 1), persons[i + 16], 'cls25-9a', 'ses-2025', i + 1));     /* same children in 2025 */
      students25.push(enroll('stu25-' + (i + 9), persons[i + 24], 'cls25-9b', 'ses-2025', i + 1));     /* left after 2025 */
    }
    for (var j = 0; j < 5; j++) {
      students26.push(enroll('stu-' + (25 + j), persons[32 + j], 'cls-6a', 'ses-2026', j + 1));  /* Junior Boys 6-A */
      students26.push(enroll('stu-' + (30 + j), persons[37 + j], 'cls-6b', 'ses-2026', j + 1));  /* Junior Girls 6-B */
    }
    students26.push(enroll('stu-35', persons[42], 'cls-9b', 'ses-2026', 9));   /* Mahnoor Raza, Senior Girls */
    students26.push(enroll('stu-36', persons[43], 'cls-6a', 'ses-2026', 6));   /* Usman Raza, Junior Boys */
    students26.sort(function (a, b) { return Number(a.id.slice(4)) - Number(b.id.slice(4)); });
    var students = students25.concat(students26);
    put('students', students);

    /* ---- timetable (2026, Mon-Fri, periods 1-6, no teacher clashes) ---- */
    var tt = [], busy = {}, tid = 0;
    for (var day = 1; day <= 5; day++) {
      for (var p = 1; p <= 6; p++) {
        classes26.forEach(function (c, ci) {
          var mine = asg26.filter(function (a) { return a.classId === c.id; });
          for (var k = 0; k < mine.length; k++) {
            var a = mine[(day + p + ci + k) % mine.length], key = day + '-' + p + '-' + a.teacherId;
            if (busy[key]) continue;
            busy[key] = 1;
            tt.push({ id: 'tt-' + (++tid), classId: c.id, day: day, period: p, subjectId: a.subjectId, teacherId: a.teacherId });
            break;
          }
        });
      }
    }
    put('timetable', tt);

    /* ---- attendance: ONCE a day per student (not subject-wise).
       2026 = last 20 days, 2025 = a few days of history. Some records carry
       fingerprint check-in/out times that match their status:
       Present in by 08:15 and out after 3+ hours, Late in after 08:15,
       Leave either manual or checked out within 3 hours. ---- */
    var att = [], tatt = [], aid = 0;
    var tById = {}; teachers.forEach(function (t) { tById[t.id] = t; });
    function localISO(date, mins) {
      var p = date.split('-');
      return new Date(+p[0], +p[1] - 1, +p[2], Math.floor(mins / 60), mins % 60, 0).toISOString();
    }
    function attRecord(date, c, s) {
      var r = R(), code = r < 0.86 ? 'P' : r < 0.93 ? 'A' : r < 0.98 ? 'L' : 'LV';
      var source = 'manual', checkIn = null, checkOut = null, inMin = 0;
      if (code === 'P' && R() < 0.6) {
        source = 'fingerprint'; inMin = 465 + Math.floor(R() * 26);        /* 07:45-08:10 */
        checkIn = localISO(date, inMin); checkOut = localISO(date, 810 + Math.floor(R() * 31)); /* 13:30-14:00 */
      } else if (code === 'L' && R() < 0.7) {
        source = 'fingerprint'; inMin = 500 + Math.floor(R() * 41);        /* 08:20-09:00, after 08:00+15 grace */
        checkIn = localISO(date, inMin); checkOut = localISO(date, 825 + Math.floor(R() * 16)); /* 13:45-14:00 */
      } else if (code === 'LV' && R() < 0.5) {
        source = 'fingerprint'; inMin = 470 + Math.floor(R() * 16);        /* 07:50-08:05 */
        checkIn = localISO(date, inMin); checkOut = localISO(date, inMin + 60 + Math.floor(R() * 91)); /* out within 3h */
      }
      var marker = c.classTeacherId && tById[c.classTeacherId] ? c.classTeacherId : 'tch-1';
      return { id: 'att-' + (++aid), date: date, classId: c.id, subjectId: 'general', studentId: s.id,
        status: code, source: source, checkIn: checkIn, checkOut: checkOut,
        markedBy: marker, markedByName: tById[marker].name,
        markedAt: checkIn || localISO(date, 510) };
    }
    for (var d = 19; d >= 0; d--) {
      var date = F.addDays(today, -d);
      if (F.dow(date) === 0) continue;
      classes26.forEach(function (c) {
        if (d === 0 && c.id === 'cls-10a') return; /* today still pending for 10-A */
        students26.filter(function (s) { return s.classId === c.id; }).forEach(function (s) {
          att.push(attRecord(date, c, s));
        });
      });
      teachers.forEach(function (t) { var r = R(); tatt.push({ id: 'tat-' + date + '-' + t.id, date: date, teacherId: t.id, status: r < 0.92 ? 'P' : r < 0.96 ? 'A' : 'L' }); });
    }
    for (var hd8 = 0; hd8 < 8; hd8++) {                       /* 2025 history, about a year ago */
      var hd = F.addDays(today, -340 + hd8); if (F.dow(hd) === 0) continue;
      classes25.forEach(function (c) {
        students25.filter(function (s) { return s.classId === c.id; }).forEach(function (s) {
          att.push(attRecord(hd, c, s));
        });
      });
    }
    put('attendance', att);
    put('teacherAttendance', tatt);
    put('holidays', [{ id: 'hol-1', date: F.addDays(today, 10), title: 'School event day' }]);

    /* ---- exams and marks ---- */
    var exams = [], marks = [], mid = 0, ability = {};
    persons.forEach(function (p) { ability[p.personId] = 0.5 + R() * 0.42; });
    function addExam(ex, studs) {
      exams.push(ex);
      studs.forEach(function (s) {
        var pct = Math.max(0.2, Math.min(1, ability[s.personId] + (R() - 0.5) * 0.25)), absent = R() < 0.03;
        marks.push({ id: 'mrk-' + (++mid), examId: ex.id, studentId: s.id, marks: absent ? null : Math.round(ex.totalMarks * pct), absent: absent, source: 'manual', confidence: null });
      });
    }
    asg26.forEach(function (a, i) { addExam({ id: 'exm-' + (i + 1), name: 'Mid-term', type: 'mid', classId: a.classId, subjectId: a.subjectId, totalMarks: 50, date: F.addDays(today, -21), status: 'published', createdBy: a.teacherId }, students26.filter(function (s) { return s.classId === a.classId; })); });
    /* named monthly tests, published, one per class+subject assignment */
    asg26.forEach(function (a, i) { addExam({ id: 'exm-m' + (i + 1), name: 'Monthly Test - September', type: 'monthly', classId: a.classId, subjectId: a.subjectId, totalMarks: 25, date: F.addDays(today, -35), status: 'published', createdBy: a.teacherId }, students26.filter(function (s) { return s.classId === a.classId; })); });
    asg26.forEach(function (a, i) { addExam({ id: 'exm-mb' + (i + 1), name: 'Monthly Test - October', type: 'monthly', classId: a.classId, subjectId: a.subjectId, totalMarks: 25, date: F.addDays(today, -7), status: 'published', createdBy: a.teacherId }, students26.filter(function (s) { return s.classId === a.classId; })); });
    asg25.forEach(function (a, i) { addExam({ id: 'exm25-' + (i + 1), name: 'Final Term', type: 'final', classId: a.classId, subjectId: a.subjectId, totalMarks: 100, date: F.addDays(today, -300), status: 'published', createdBy: a.teacherId }, students25.filter(function (s) { return s.classId === a.classId; })); });
    exams.push({ id: 'exm-q2', name: 'Quiz 2', type: 'quiz', classId: 'cls-9a', subjectId: 'sub-3', totalMarks: 20, date: F.addDays(today, -2), status: 'pending', createdBy: 'tch-1' });
    exams.push({ id: 'exm-q3', name: 'Quiz 3', type: 'quiz', classId: 'cls-9a', subjectId: 'sub-4', totalMarks: 20, date: F.addDays(today, -1), status: 'extracted', createdBy: 'tch-1' });
    students26.filter(function (s) { return s.classId === 'cls-9a'; }).forEach(function (s) {
      var conf = 0.55 + R() * 0.44;
      marks.push({ id: 'mrk-' + (++mid), examId: 'exm-q3', studentId: s.id, marks: conf < 0.6 ? null : Math.round(20 * (0.4 + R() * 0.55)), absent: false, source: 'ocr', confidence: Math.round(conf * 100) / 100 });
    });
    exams.forEach(function (ex) { if (!ex.campusId) ex.campusId = classCampus[ex.classId] || ''; });
    put('exams', exams);
    put('marks', marks);
    put('examImages', []);
    /* demo answer papers so the student/parent paper flow can be shown.
       Pages are inline SVG data URLs (ED.papers.pagesOf passes data: URLs through);
       real uploads are stored in IndexedDB as before. */
    function demoPaper(name, subject, examName, marksLine) {
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="900">' +
        '<rect width="700" height="900" fill="#fffdf5"/>' +
        '<text x="40" y="60" font-family="Arial" font-size="26" fill="#222">Akhtar Science Academy</text>' +
        '<text x="40" y="100" font-family="Arial" font-size="20" fill="#444">' + examName + ' | ' + subject + '</text>' +
        '<text x="40" y="140" font-family="Arial" font-size="20" fill="#444">Name: ' + name + '</text>' +
        '<text x="520" y="90" font-family="Arial" font-size="34" fill="#c0392b">' + marksLine + '</text>' +
        [0,1,2,3,4,5].map(function (i) { return '<line x1="40" y1="' + (200 + i * 90) + '" x2="660" y2="' + (200 + i * 90) + '" stroke="#d8d2c0"/>' +
          '<text x="40" y="' + (190 + i * 90) + '" font-family="Arial" font-size="18" fill="#555">Q' + (i + 1) + '. Answer written by the student (demo paper).</text>'; }).join('') +
        '</svg>';
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    }
    function markLine(examId, studentId, total) {
      var m = marks.filter(function (x) { return x.examId === examId && x.studentId === studentId; })[0];
      return m && !m.absent && m.marks !== null ? m.marks + '/' + total : '';
    }
    put('paperScans', [
      { id: 'scan-demo-1', examId: 'exm-m1', studentId: 'stu-1', pages: [demoPaper('Ali Raza', 'Mathematics', 'Monthly Test - September', markLine('exm-m1', 'stu-1', 25))],
        remark: 'Good work. Keep practising word problems.', token: 'demo-paper-ali-sep', revoked: false, uploadedBy: 'Bilal Ahmed', uploadedAt: F.addDays(today, -34) + 'T10:00:00.000Z' },
      { id: 'scan-demo-2', examId: 'exm-m14', studentId: 'stu-30', pages: [demoPaper('Ayesha Raza', 'English', 'Monthly Test - September', markLine('exm-m14', 'stu-30', 25))],
        remark: 'Neat handwriting, well done.', token: 'demo-paper-ayesha-sep', revoked: false, uploadedBy: 'Fatima Zahra', uploadedAt: F.addDays(today, -34) + 'T11:00:00.000Z' }
    ]);
    var scale = [['A+', 90, 'Outstanding'], ['A', 80, 'Excellent'], ['B', 70, 'Very good'], ['C', 60, 'Good'], ['D', 50, 'Satisfactory'], ['E', 40, 'Pass'], ['F', 0, 'Fail']];
    put('gradingScale', scale.map(function (g, i) { return { id: 'gr-' + (i + 1), grade: g[0], minPercent: g[1], remarks: g[2] }; }));

    /* ---- fees ---- */
    var heads = [];
    classes.forEach(function (c) {
      var big = c.name === '10';
      heads.push({ id: 'fs-' + c.id + '-1', classId: c.id, headName: 'Tuition fee', amount: big ? 3500 : 3000, frequency: 'monthly' });
      heads.push({ id: 'fs-' + c.id + '-2', classId: c.id, headName: 'Computer lab', amount: 300, frequency: 'monthly' });
      heads.push({ id: 'fs-' + c.id + '-3', classId: c.id, headName: 'Exam fund', amount: 200, frequency: 'monthly' });
    });
    put('feeStructures', heads);
    var plans = { 'fp-0': 0, 'fp-1': 10, 'fp-2': 25 }, invoices = [], payments = [], iid = 0, pid = 0, methods = ['Cash', 'Bank transfer', 'JazzCash', 'Easypaisa'];
    function invoice(s, month, paid, due) {
      var items = heads.filter(function (x) { return x.classId === s.classId && x.frequency === 'monthly'; }).map(function (x) { return { head: x.headName, amount: x.amount }; });
      var gross = items.reduce(function (a, b) { return a + b.amount; }, 0), disc = Math.round(gross * plans[s.feePlanId] / 100), total = gross - disc;
      if (paid === 'all') paid = total;
      var inv = { id: 'inv-' + (++iid), studentId: s.id, month: month, items: items, gross: gross, discount: disc, fine: 0, total: total, paid: paid, dueDate: due || month + '-10', status: paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid' };
      invoices.push(inv);
      if (paid > 0) payments.push({ id: 'pay-' + (++pid), invoiceId: inv.id, studentId: s.id, amount: paid, method: methods[pid % 4], date: month + '-' + pad(2 + (pid % 8)), receivedBy: 'Senior Boys Admin', receiptNo: 'RC-' + String(1000 + pid) });
    }
    [[lastMonth, 0.7, 0.15], [thisMonth, 0.4, 0.1]].forEach(function (mm) {
      students26.forEach(function (s) {
        var items = heads.filter(function (h) { return h.classId === s.classId && h.frequency === 'monthly'; }), total = items.reduce(function (a, b) { return a + b.amount; }, 0) * (1 - plans[s.feePlanId] / 100);
        var r = R(); invoice(s, mm[0], r < mm[1] ? 'all' : r < mm[1] + mm[2] ? Math.round(total / 2 / 100) * 100 : 0);
      });
    });
    var oldMonth = F.monthKey(F.addDays(today, -240));    /* dues that stayed unpaid from the 2025 batch */
    invoice(students25[0], oldMonth, 0); invoice(students25[2], oldMonth, 1500); invoice(students25[4], oldMonth, 0);
    /* spread some of this month's payments over today/yesterday with different
       receivers, so the Daily collection view has demo data */
    var receivers = ['Senior Boys Admin', 'Senior Girls Admin', 'Junior Boys Admin', 'Junior Girls Admin'];
    var recentPays = payments.filter(function (x) { return F.monthKey(x.date) === thisMonth; });
    recentPays.forEach(function (x, i) {
      if (x.date > today) x.date = today;
      if (i % 5 === 0) x.date = today;
      else if (i % 5 === 1) x.date = F.addDays(today, -1);
      x.receivedBy = receivers[i % receivers.length];
    });
    put('feeInvoices', invoices);
    put('feePayments', payments);

    /* ---- salary ---- */
    put('advances', [{ id: 'adv-1', teacherId: 'tch-3', amount: 10000, monthlyCut: 2500, balance: 7500, date: F.addDays(today, -60) }]);
    put('salaries', teachers.map(function (t, i) {
      var allow = i === 0 ? 3000 : 0, adv = i === 2 ? 2500 : 0;
      return { id: 'sal-' + (i + 1), teacherId: t.id, month: lastMonth, base: t.baseSalary, allowances: allow, deductions: 0, advance: adv, net: t.baseSalary + allow - adv, status: 'paid', paidDate: lastMonth + '-28', method: 'Bank transfer', notes: '', advanceApplied: true };
    }));

    /* ---- expenses ---- */
    var cats = ['Electricity', 'Water', 'Internet', 'Equipment', 'Repair', 'Stationery', 'Rent'];
    put('expenseCategories', cats.map(function (n, i) { return { id: 'exc-' + (i + 1), name: n, isArchived: false }; }));
    var ex = [], eid = 0;
    [F.prevMonth(lastMonth), lastMonth, thisMonth].forEach(function (m, mi) {
      var add = function (cat, amt, day, desc, method) { ex.push({ id: 'exp-' + (++eid), categoryId: 'exc-' + cat, amount: amt, date: m + '-' + pad(day), description: desc, method: method || 'Bank transfer', receipt: '' }); };
      add(7, 60000, 1, 'Building rent');
      add(1, 17000 + mi * 1500, 8, 'Electricity bill');
      add(3, 4500, 9, 'Internet bill');
      add(2, 3200, 12, 'Water bill', 'Cash');
      if (mi === 1) { add(4, 22000, 14, 'Projector for class 10-A', 'Cash'); add(5, 6800, 18, 'Classroom door repair', 'Cash'); }
      if (mi === 2) { add(6, 5400, 5, 'Markers, registers and chalk', 'Cash'); }
    });
    put('expenses', ex);

    /* ---- communication ---- */
    put('announcements', [
      { id: 'ann-1', title: 'Parent-teacher meeting', body: 'The parent-teacher meeting will be held on Saturday at 10:00 AM in the main hall. Please attend.', audience: 'all', createdBy: 'usr-admin', createdByName: 'Senior Boys Admin', createdAt: F.addDays(today, -3) + 'T09:00:00.000Z' },
      { id: 'ann-2', title: 'Mid-term results', body: 'Mid-term results for class 9-A are published. Please review your marks.', audience: 'cls-9a', createdBy: 'usr-1', createdByName: 'Bilal Ahmed', createdAt: F.addDays(today, -1) + 'T11:30:00.000Z' }
    ]);
    put('messageTemplates', Object.keys(ED.wa.DEFAULT_TEMPLATES).map(function (k, i) { return { id: 'mt-' + (i + 1), type: k, text: ED.wa.DEFAULT_TEMPLATES[k] }; }));
    put('sendHistory', [
      { id: 'wh-1', studentId: 'stu-4', studentName: 'Zainab Noor', number: students26[3].parentWhatsapp, type: 'absent', message: 'Assalam o Alaikum Mr. Noor, Zainab Noor (9-A) was absent from school.', status: 'queued', createdBy: 'usr-1', createdByName: 'Bilal Ahmed', at: F.addDays(today, -2) + 'T10:00:00.000Z' },
      { id: 'wh-2', studentId: 'stu-9', studentName: 'Danish Ahmad', number: students26[8].parentWhatsapp, type: 'fee', message: 'Assalam o Alaikum Mr. Ahmad, fee reminder for Danish Ahmad (9-B).', status: 'queued', createdBy: 'usr-admin', createdByName: 'Senior Boys Admin', at: F.addDays(today, -1) + 'T12:15:00.000Z' }
    ]);
    put('auditLog', [
      { id: 'au-1', userId: 'usr-admin', userName: 'Senior Boys Admin', role: 'admin', action: 'publish', entity: 'results', summary: 'Published Mid-term results for class 9-A Mathematics', at: F.addDays(today, -20) + 'T14:00:00.000Z' },
      { id: 'au-2', userId: 'usr-admin', userName: 'Senior Boys Admin', role: 'admin', action: 'create', entity: 'fees', summary: 'Generated fee invoices for ' + F.monthLabel(thisMonth), at: F.addDays(today, -13) + 'T09:30:00.000Z' },
      { id: 'au-3', userId: 'usr-admin', userName: 'Senior Boys Admin', role: 'admin', action: 'pay', entity: 'salary', summary: 'Paid salaries for ' + F.monthLabel(lastMonth), at: lastMonth + '-28T16:00:00.000Z' },
      { id: 'au-4', userId: 'usr-1', userName: 'Bilal Ahmed', role: 'teacher', action: 'update', entity: 'attendance', summary: 'Marked attendance for class 9-A', at: today + 'T08:40:00.000Z' }
    ]);
    put('trash', []);

    var settings = Object.assign({}, ED.data.DEFAULTS, { schoolName: 'EduDesk Public School', address: 'Model Town, Lahore', phone: '+92 42 1234567', activeSessionId: 'ses-2026' });
    Object.keys(data).forEach(function (col) { S._writeList(col, data[col]); });
    S.setObject('settings', settings);
    localStorage.setItem(FLAG, VERSION);
  }

  /* ---- upgrades from older saved data (nothing is deleted) ---- */
  function migrate2to3() {
    var S = ED.storage, now = new Date().toISOString(), active = 'ses-2026';
    try { active = (JSON.parse(localStorage.getItem('edudesk:settings')) || {}).activeSessionId || active; } catch (e) {}
    S._writeList('attendance', S._readList('attendance').map(function (a) { return a.subjectId ? a : Object.assign({}, a, { subjectId: 'general' }); }));
    S._writeList('students', S._readList('students').map(function (s) { return Object.assign({ sessionId: active, fatherCnic: '', bForm: '' }, s); }));
    S._writeList('teachers', S._readList('teachers').map(function (t) { return Object.assign({ canEditProfile: false }, t); }));
  }
  function migrate3to4() {
    var S = ED.storage;
    S._writeList('students', S._readList('students').map(function (s) { return s.personId ? s : Object.assign({ personId: 'per-' + s.id }, s); }));
    ['paperScans', 'trash'].forEach(function (c) { if (!localStorage.getItem('edudesk:' + c)) S._writeList(c, []); });
  }

  function migrate4to5() {
    var S = ED.storage, hash = ED.auth.hash, now = new Date().toISOString();
    if (!S._readList('campuses').length) {
      S._writeList('campuses', CAMPUSES.map(function (c) { return Object.assign({ createdAt: now, updatedAt: now }, c); }));
    }
    var camps = S._readList('campuses'), allIds = camps.map(function (c) { return c.id; });
    var home = camps.filter(function (c) { return c.id === 'cmp-sb'; })[0] ? 'cmp-sb' : (allIds[0] || '');
    var classes = S._readList('classes').map(function (c) { return c.campusId ? c : Object.assign({}, c, { campusId: home }); });
    S._writeList('classes', classes);
    var classCampus = {}; classes.forEach(function (c) { classCampus[c.id] = c.campusId; });
    S._writeList('teachers', S._readList('teachers').map(function (t) { return t.campusId ? t : Object.assign({}, t, { campusId: home }); }));
    var students = S._readList('students').map(function (s) {
      return s.campusId ? s : Object.assign({}, s, { campusId: classCampus[s.classId] || home });
    });
    S._writeList('students', students);
    if (!S._readList('rolePermissions').length) {
      S._writeList('rolePermissions', ED.data.defaultRolePermissions().map(function (r) {
        return Object.assign({ createdAt: now, updatedAt: now }, r);
      }));
    }
    var users = S._readList('users');
    users = users.map(function (u) {
      return u.role === 'admin' && !u.campusIds ? Object.assign({}, u, { campusIds: allIds.slice() }) : u;
    });
    function addUser(u) {
      if (!users.some(function (x) { return x.id === u.id || (u.email && x.email && x.email.toLowerCase() === u.email) || (u.cnic && x.cnic === u.cnic); })) {
        users.push(Object.assign({ createdAt: now, updatedAt: now, status: 'active' }, u));
      }
    }
    addUser({ id: 'usr-super', name: 'Super Admin', email: 'super@edudesk.pk', passwordHash: hash('super123'), role: 'superadmin' });
    var firstStudent = students.filter(function (s) { return s.status === 'active'; })[0] || students[0];
    if (firstStudent) {
      addUser({ id: 'usr-student', name: firstStudent.name, email: 'student@edudesk.pk', passwordHash: hash('student123'),
        role: 'student', personId: firstStudent.personId || firstStudent.id });
      var withCnic = students.filter(function (s) { return s.fatherCnic; })[0];
      if (withCnic) addUser({ id: 'usr-parent', name: withCnic.parentName || 'Parent', email: '', cnic: withCnic.fatherCnic,
        passwordHash: hash('parent123'), role: 'parent' });
    }
    S._writeList('users', users);
  }

  /* New modules (e.g. Promotion in 5.5.0) gain their default permission rows
     on existing saved data too; rows the super admin already changed are kept. */
  function ensurePermissionRows() {
    var S = ED.storage, now = new Date().toISOString();
    var rows = S._readList('rolePermissions');
    if (!rows.length) return; /* fresh/migrating data seeds the full matrix */
    var have = {}; rows.forEach(function (r) { have[r.role + '|' + r.module] = 1; });
    var missing = ED.data.defaultRolePermissions().filter(function (r) { return !have[r.role + '|' + r.module]; });
    if (missing.length) {
      S._writeList('rolePermissions', rows.concat(missing.map(function (r) {
        return Object.assign({ createdAt: now, updatedAt: now }, r);
      })));
    }
  }


  /* Portal analytics is new in 5.5.0, but the Analytics module already
     existed for admin/teacher, so existing saved data already holds
     student/parent rows with view off (the old default) and
     ensurePermissionRows() will not touch them. Turn view on once so
     students/parents get the new page; after that the super admin's
     matrix choice sticks (the flag stops this running again). */
  function ensurePortalAnalytics() {
    var S = ED.storage, now = new Date().toISOString();
    try { if (localStorage.getItem('edudesk:portal-analytics-540')) return; } catch (e) {}
    var rows = S._readList('rolePermissions');
    if (!rows.length) return; /* fresh/migrating data seeds the new defaults */
    var changed = false;
    rows = rows.map(function (r) {
      if ((r.role === 'student' || r.role === 'parent') && r.module === 'analytics' && !r.view) {
        changed = true;
        return Object.assign({}, r, { view: true, updatedAt: now });
      }
      return r;
    });
    if (changed) S._writeList('rolePermissions', rows);
    try { localStorage.setItem('edudesk:portal-analytics-540', '1'); } catch (e) {}
  }

  /* Existing saved data (pre-5.5.0) has no named monthly tests or demo papers:
     add published Monthly Test exams + marks once, without touching anything else. */
  function ensureMonthlyDemo() {
    var S = ED.storage, F = ED.fmt, now = new Date().toISOString();
    var exams = S._readList('exams');
    if (!exams.length || exams.some(function (e) { return e.type === 'monthly'; })) return;
    var students = S._readList('students'), assignments = S._readList('assignments');
    var classCampus = {}; S._readList('classes').forEach(function (c) { classCampus[c.id] = c.campusId; });
    if (!students.length || !assignments.length) return;
    var active = '';
    try { active = (JSON.parse(localStorage.getItem('edudesk:settings')) || {}).activeSessionId || ''; } catch (e) {}
    var asg = assignments.filter(function (a) { return !active || a.sessionId === active; });
    if (!asg.length) asg = assignments;
    var marks = S._readList('marks'), today = F.today();
    [['September', -35, 'exm-m'], ['October', -7, 'exm-mb']].forEach(function (mo) {
      asg.forEach(function (a, i) {
        var ex = { id: mo[2] + (i + 1), name: 'Monthly Test - ' + mo[0], type: 'monthly', classId: a.classId,
          campusId: classCampus[a.classId] || '', subjectId: a.subjectId, totalMarks: 25, date: F.addDays(today, mo[1]), status: 'published',
          createdBy: a.teacherId, createdAt: now, updatedAt: now };
        if (exams.some(function (e) { return e.id === ex.id; })) return;
        exams.push(ex);
        students.filter(function (x) { return x.classId === a.classId; }).forEach(function (x) {
          var seedNum = 0, key = x.id + ex.id;
          for (var c = 0; c < key.length; c++) seedNum = (seedNum * 31 + key.charCodeAt(c)) % 997;
          marks.push({ id: 'mrk-' + ex.id + '-' + x.id, examId: ex.id, studentId: x.id,
            marks: 10 + (seedNum % 16), absent: false, source: 'manual', confidence: null, createdAt: now, updatedAt: now });
        });
      });
    });
    S._writeList('exams', exams); S._writeList('marks', marks);
    var scans = S._readList('paperScans');
    function demoScan(id, examId, studentId, remark) {
      var stu = students.filter(function (x) { return x.id === studentId; })[0];
      var ex = exams.filter(function (e) { return e.id === examId; })[0];
      if (!stu || !ex || scans.some(function (x) { return x.examId === examId && x.studentId === studentId; })) return;
      var m = marks.filter(function (x) { return x.examId === examId && x.studentId === studentId; })[0];
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="900"><rect width="700" height="900" fill="#fffdf5"/>' +
        '<text x="40" y="60" font-family="Arial" font-size="26" fill="#222">Akhtar Science Academy</text>' +
        '<text x="40" y="100" font-family="Arial" font-size="20" fill="#444">' + ex.name + '</text>' +
        '<text x="40" y="140" font-family="Arial" font-size="20" fill="#444">Name: ' + stu.name + '</text>' +
        '<text x="520" y="90" font-family="Arial" font-size="34" fill="#c0392b">' + (m ? m.marks + '/25' : '') + '</text>' +
        '<text x="40" y="220" font-family="Arial" font-size="18" fill="#555">Answer written by the student (demo paper).</text></svg>';
      scans.push({ id: id, examId: examId, studentId: studentId,
        pages: ['data:image/svg+xml;utf8,' + encodeURIComponent(svg)], remark: remark,
        token: 'demo-' + id, revoked: false, uploadedBy: 'School', uploadedAt: now, createdAt: now, updatedAt: now });
    }
    demoScan('scan-demo-1', 'exm-m1', 'stu-1', 'Good work. Keep practising word problems.');
    demoScan('scan-demo-2', 'exm-m14', 'stu-30', 'Neat handwriting, well done.');
    S._writeList('paperScans', scans);
  }

  /* Existing saved data may have no payments dated today/yesterday, so the
     Daily collection view would look empty. Once only: re-date a few recent
     payments (amounts unchanged) and vary the receiver names. */
  function ensureDailyPayments() {
    var S = ED.storage, F = ED.fmt, today = F.today(), yesterday = F.addDays(today, -1);
    try { if (localStorage.getItem('edudesk:daily-payments-demo')) return; } catch (e) {}
    var pays = S._readList('feePayments');
    if (!pays.length) return;
    var hasRecent = pays.some(function (x) { return x.date === today || x.date === yesterday; });
    if (!hasRecent) {
      var receivers = ['Senior Boys Admin', 'Senior Girls Admin', 'Junior Boys Admin', 'Junior Girls Admin'];
      var sorted = pays.slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 9);
      var ids = {}; sorted.forEach(function (x, i) { ids[x.id] = i; });
      pays = pays.map(function (x) {
        if (!(x.id in ids)) return x;
        var i = ids[x.id];
        return Object.assign({}, x, { date: i % 2 === 0 ? today : yesterday, receivedBy: receivers[i % receivers.length] });
      });
      S._writeList('feePayments', pays);
    }
    try { localStorage.setItem('edudesk:daily-payments-demo', '1'); } catch (e) {}
  }


  /* 5.5.0 demo roles on existing saved data: one admin per campus and the
     demo parent's four children (one per campus). Idempotent; customised
     assignments are left alone, the old combined junior@ admin is kept. */
  function ensureCampusRoles() {
    var S = ED.storage, F = ED.fmt, hash = ED.auth.hash, now = new Date().toISOString();
    var campuses = S._readList('campuses'), users = S._readList('users');
    if (!campuses.length || !users.length) return;
    var changed = false;
    [['usr-admin-sg', 'Senior Girls Admin', 'sg@edudesk.pk', 'cmp-sg'],
     ['usr-admin-jb', 'Junior Boys Admin', 'jb@edudesk.pk', 'cmp-jb'],
     ['usr-admin-jg', 'Junior Girls Admin', 'jg@edudesk.pk', 'cmp-jg']].forEach(function (a) {
      if (!campuses.some(function (c) { return c.id === a[3]; })) return;
      if (users.some(function (u) { return u.id === a[0] || (u.email && u.email.toLowerCase() === a[2]); })) return;
      users.push({ id: a[0], name: a[1], email: a[2], passwordHash: hash('admin123'), role: 'admin',
        campusIds: [a[3]], status: 'active', createdAt: now, updatedAt: now });
      changed = true;
    });
    /* untouched seed default only: admin@ covering Senior Boys + Senior Girls
       becomes Senior Boys only, now that Senior Girls has its own admin */
    users = users.map(function (u) {
      var ids = (u.campusIds || []).slice().sort().join(',');
      if (u.email && u.email.toLowerCase() === 'admin@edudesk.pk' && ids === 'cmp-sb,cmp-sg') {
        changed = true;
        return Object.assign({}, u, { campusIds: ['cmp-sb'], updatedAt: now });
      }
      return u;
    });
    if (changed) S._writeList('users', users);

    /* siblings for the demo parent in Senior Girls and Junior Boys */
    var parent = users.filter(function (u) { return u.role === 'parent' && u.cnic; })[0];
    var students = S._readList('students'), classes = S._readList('classes');
    if (!parent || !students.length || !classes.length) return;
    var digits = function (x) { return String(x || '').replace(/\D/g, ''); };
    var kids = students.filter(function (x) { return digits(x.fatherCnic) === digits(parent.cnic); });
    if (!kids.length) return;
    var active = '';
    try { active = (JSON.parse(localStorage.getItem('edudesk:settings')) || {}).activeSessionId || ''; } catch (e) {}
    var base = kids.filter(function (x) { return x.sessionId === active; })[0] || kids[0];
    var haveCampus = {};
    kids.forEach(function (x) { if (x.sessionId === base.sessionId) haveCampus[x.campusId] = 1; });
    var added = [];
    [['stu-35', 'per-43', 'Mahnoor Raza', 'female', '2010-05-14', 'cmp-sg'],
     ['stu-36', 'per-44', 'Usman Raza', 'male', '2013-09-02', 'cmp-jb']].forEach(function (x) {
      if (haveCampus[x[5]]) return;
      if (students.some(function (y) { return y.id === x[0] || y.personId === x[1]; })) return;
      var cls = classes.filter(function (c) { return c.campusId === x[5] && c.sessionId === base.sessionId; })[0];
      if (!cls) return;
      var rolls = students.filter(function (y) { return y.classId === cls.id; })
        .map(function (y) { return parseInt(y.rollNo, 10) || 0; });
      var roll = (rolls.length ? Math.max.apply(null, rolls) : 0) + 1;
      var row = Object.assign({}, base, { id: x[0], personId: x[1], name: x[2], gender: x[3], dob: x[4],
        bForm: '', classId: cls.id, campusId: x[5], rollNo: roll < 10 ? '0' + roll : '' + roll,
        status: 'active', admissionDate: F.today(), createdAt: now, updatedAt: now });
      delete row.promotedFrom;
      students.push(row); added.push(row);
    });
    if (!added.length) return;
    S._writeList('students', students);
    /* a current-month invoice each, from the class fee heads, so the parent
       fees view shows all four children */
    var heads = S._readList('feeStructures'), invoices = S._readList('feeInvoices');
    var month = F.monthKey(F.today()), invChanged = false;
    added.forEach(function (row) {
      if (invoices.some(function (i) { return i.studentId === row.id && i.month === month; })) return;
      var items = heads.filter(function (h) { return h.classId === row.classId && h.frequency === 'monthly'; })
        .map(function (h) { return { head: h.headName, amount: h.amount }; });
      if (!items.length) return;
      var gross = items.reduce(function (a, b) { return a + b.amount; }, 0);
      invoices.push({ id: 'inv-' + row.id + '-' + month, studentId: row.id, month: month, items: items,
        gross: gross, discount: 0, fine: 0, total: gross, paid: 0, dueDate: month + '-10',
        status: 'unpaid', createdAt: now, updatedAt: now });
      invChanged = true;
    });
    if (invChanged) S._writeList('feeInvoices', invoices);
  }



  /* Attendance used to be subject-wise; it is now once a day. Collapse any
     old subject-wise records to one record per student per day, once
     (flagged; re-runs only if duplicates somehow reappear, e.g. a restore).
     Status: check-out within 3h of check-in -> LV; else any Late -> L;
     else any Present -> P; else any Leave -> LV; else Absent.
     Earliest check-in, latest check-out/markedAt are kept, and the source
     is fingerprint if any of the merged records was. */
  function ensureDailyAttendance() {
    var S = ED.storage, now = new Date().toISOString();
    var rows = S._readList('attendance');
    if (!rows.length) return;
    var groups = {}, order = [], hasDup = false;
    rows.forEach(function (r) {
      var k = r.studentId + '|' + r.date;
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(r);
      if (groups[k].length > 1) hasDup = true;
    });
    var flagged = false;
    try { flagged = !!localStorage.getItem('edudesk:daily-attendance-v1'); } catch (e) {}
    if (flagged && !hasDup) return;
    var out = order.map(function (k) {
      var g = groups[k];
      if (g.length === 1) {
        var one = g[0];
        return one.subjectId === 'general' ? one : Object.assign({}, one, { subjectId: 'general' });
      }
      var has = function (code) { return g.some(function (r) { return r.status === code; }); };
      var ins = g.map(function (r) { return r.checkIn; }).filter(Boolean).sort();
      var outs = g.map(function (r) { return r.checkOut; }).filter(Boolean).sort();
      var checkIn = ins[0] || null, checkOut = outs.length ? outs[outs.length - 1] : null;
      var earlyOut = checkIn && checkOut &&
        (new Date(checkOut).getTime() - new Date(checkIn).getTime()) <= 3 * 60 * 60 * 1000;
      var status = earlyOut ? 'LV' : has('L') ? 'L' : has('P') ? 'P' : has('LV') ? 'LV' : 'A';
      var latest = g.slice().sort(function (a, b) {
        return String(b.markedAt || '').localeCompare(String(a.markedAt || ''));
      })[0];
      var base = g.filter(function (r) { return r.source === 'fingerprint'; })[0] || latest;
      var created = g.map(function (r) { return r.createdAt; }).filter(Boolean).sort()[0];
      return Object.assign({}, base, {
        subjectId: 'general', status: status,
        source: g.some(function (r) { return r.source === 'fingerprint' || r.checkIn; }) ? 'fingerprint' : (base.source || 'manual'),
        checkIn: checkIn, checkOut: checkOut,
        markedBy: latest.markedBy, markedByName: latest.markedByName, markedAt: latest.markedAt,
        createdAt: created || base.createdAt, updatedAt: now
      });
    });
    S._writeList('attendance', out);
    try { localStorage.setItem('edudesk:daily-attendance-v1', '1'); } catch (e) {}
  }

  /* Old saved data: Ayesha Raza (Junior Girls) was seeded before she became
     the demo parent's fourth child, so her enrollment still carries her own
     father CNIC and the parent only sees three children. Relink her to the
     demo parent once; a customised record (different family name) is left
     alone, and the flag stops this running again after a later edit. */

  function ensureClassTimings() {
    var S = ED.storage, changed = false;
    var list = S._readList('classes').map(function (c) {
      if (c.startTime && c.endTime) return c;
      changed = true;
      var junior = c.campusId === 'cmp-jb' || c.campusId === 'cmp-jg';
      return Object.assign({}, c, {
        startTime: c.startTime || (junior ? '08:30' : '08:00'),
        endTime: c.endTime || (junior ? '13:30' : '14:00'),
        lateGraceMinutes: c.lateGraceMinutes === undefined ? 15 : c.lateGraceMinutes
      });
    });
    if (changed) S._writeList('classes', list);
  }

  function ensureDemoParent() {
    var S = ED.storage, now = new Date().toISOString();
    try { if (localStorage.getItem('edudesk:ayesha-relink-v1')) return; } catch (e) {}
    var users = S._readList('users'), students = S._readList('students'), campuses = S._readList('campuses');
    var parent = users.filter(function (u) { return u.role === 'parent' && u.cnic; })[0];
    if (!parent || !students.length) return; /* no demo parent yet: check again next boot */
    var digits = function (x) { return String(x || '').replace(/\D/g, ''); };
    var kids = students.filter(function (x) { return digits(x.fatherCnic) === digits(parent.cnic); });
    var jg = campuses.filter(function (c) { return c.id === 'cmp-jg' || c.name === 'Junior Girls'; })[0];
    if (!kids.length || !jg) return; /* demo family not present yet: check again next boot */
    if (kids.length && jg) {
      var active = '';
      try { active = (JSON.parse(localStorage.getItem('edudesk:settings')) || {}).activeSessionId || ''; } catch (e) {}
      var base = kids.filter(function (x) { return x.sessionId === active; })[0] || kids[0];
      var changed = false;
      students = students.map(function (x) {
        if (x.name !== 'Ayesha Raza' || x.campusId !== jg.id) return x;
        if (digits(x.fatherCnic) === digits(parent.cnic)) return x; /* already linked */
        if (x.fatherCnic && !/raza/i.test(x.parentName || '')) return x; /* customised: leave alone */
        changed = true;
        return Object.assign({}, x, { fatherCnic: parent.cnic,
          parentName: base.parentName || parent.name,
          parentWhatsapp: base.parentWhatsapp || x.parentWhatsapp, updatedAt: now });
      });
      if (changed) S._writeList('students', students);
    }
    try { localStorage.setItem('edudesk:ayesha-relink-v1', '1'); } catch (e) {}
  }

  /* Exams created before campus-wise results have no campusId: fill it from
     the exam's class. Idempotent; exams that already carry one are kept. */
  function ensureExamCampus() {
    var S = ED.storage;
    var exams = S._readList('exams');
    if (!exams.length || !exams.some(function (e) { return !e.campusId; })) return;
    var classCampus = {};
    S._readList('classes').forEach(function (c) { classCampus[c.id] = c.campusId; });
    var changed = false;
    exams = exams.map(function (e) {
      if (e.campusId || !classCampus[e.classId]) return e;
      changed = true;
      return Object.assign({}, e, { campusId: classCampus[e.classId] });
    });
    if (changed) S._writeList('exams', exams);
  }

  /* Demo seed once assigned teachers across campuses (e.g. the Senior Boys
     teacher taught Maths in Senior Girls 9-B, so 9-B showed in his classes).
     Retarget only the untouched seed assignment rows to the same-campus
     replacement; anything an admin changed or created is left alone, so a
     deliberate cross-campus assignment still works. Seed timetable rows for
     the old combos follow, unless that would clash the teacher. Exams/marks
     are history and are not moved. */
  function ensureCampusAssignments() {
    var S = ED.storage, now = new Date().toISOString();
    var fix = [
      ['asg-2', 'tch-1', 'cls-9b', 'sub-3', 'cls-10a', 'sub-3'],
      ['asg-5', 'tch-2', 'cls-9a', 'sub-1', 'cls-9b', 'sub-2'],
      ['asg-7', 'tch-2', 'cls-10a', 'sub-1', 'cls-9b', 'sub-3'],
      ['asg-10', 'tch-3', 'cls-9b', 'sub-5', 'cls-9a', 'sub-5'],
      ['asg25-2', 'tch-1', 'cls25-9b', 'sub-3', 'cls25-9a', 'sub-4'],
      ['asg25-3', 'tch-2', 'cls25-9a', 'sub-1', 'cls25-9b', 'sub-2']
    ];
    var asg = S._readList('assignments'), classes = S._readList('classes');
    if (!asg.length || !classes.length) return;
    var changed = false;
    fix.forEach(function (f) {
      var row = asg.filter(function (a) { return a.id === f[0] && a.teacherId === f[1] && a.classId === f[2] && a.subjectId === f[3]; })[0];
      if (!row || !classes.some(function (c) { return c.id === f[4]; })) return;
      var dup = asg.some(function (a) { return a.id !== row.id && a.teacherId === f[1] && a.classId === f[4] && a.subjectId === f[5]; });
      if (dup) { asg = asg.filter(function (a) { return a.id !== row.id; }); }
      else { row.classId = f[4]; row.subjectId = f[5]; row.updatedAt = now; }
      changed = true;
    });
    if (changed) S._writeList('assignments', asg);
    var tt = S._readList('timetable'), ttChanged = false;
    fix.slice(0, 4).forEach(function (f) {
      tt = tt.filter(function (t) {
        if (!(t.teacherId === f[1] && t.classId === f[2] && t.subjectId === f[3])) return true;
        ttChanged = true;
        var clash = tt.some(function (x) { return x !== t && x.teacherId === f[1] && x.day === t.day && x.period === t.period; });
        if (clash) return false;
        t.classId = f[4]; t.subjectId = f[5]; t.updatedAt = now;
        return true;
      });
    });
    if (ttChanged) S._writeList('timetable', tt);
  }

  window.ED = window.ED || {};
  ED.seed = {
    VERSION: VERSION,
    ensure: function () {
      var v = localStorage.getItem(FLAG);
      if (v === VERSION) { ensurePermissionRows(); ensurePortalAnalytics(); ensureMonthlyDemo(); ensureDailyPayments(); ensureDailyAttendance(); ensureClassTimings(); ensureDemoParent(); ensureCampusRoles(); ensureExamCampus(); ensureCampusAssignments(); return Promise.resolve(); }
      if (v === '2') { migrate2to3(); migrate3to4(); migrate4to5(); localStorage.setItem(FLAG, VERSION); }
      else if (v === '3') { migrate3to4(); migrate4to5(); localStorage.setItem(FLAG, VERSION); }
      else if (v === '4') { migrate4to5(); localStorage.setItem(FLAG, VERSION); }
      else build();
      ensurePermissionRows(); ensurePortalAnalytics(); ensureMonthlyDemo(); ensureDailyPayments(); ensureDailyAttendance(); ensureClassTimings(); ensureDemoParent(); ensureCampusRoles(); ensureExamCampus(); ensureCampusAssignments();
      return Promise.resolve();
    },
    reset: function () {
      ED.storage.clearAll();
      localStorage.removeItem(FLAG);
      try { localStorage.removeItem('edudesk:daily-payments-demo'); localStorage.removeItem('edudesk:daily-attendance-v1'); localStorage.removeItem('edudesk:ayesha-relink-v1'); } catch (e) {}
      build();
      if (ED.blobs) ED.blobs.clear().catch(function () {});
    },
    clearEverything: function () {
      ED.storage.clearAll();
      localStorage.removeItem(FLAG);
      if (ED.blobs) ED.blobs.clear().catch(function () {});
    }
  };
})();
