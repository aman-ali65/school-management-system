(async function () {
  var session = await ED.shell.init({ role: 'admin', active: 'award-sheet' });
  if (!session) return;
  var S = ED.storage, F = ED.fmt, U = ED.ui, I = ED.icons, h = F.esc, A = ED.audit, D = ED.data;
  var ctx = await D.context(session);
  var d = await D.load(['exams', 'marks', 'students', 'classes', 'subjects', 'sessions', 'campuses', 'gradingScale', 'teachers']);
  var settings = await D.settings();
  var allowed = ctx.campuses.length ? ctx.campuses : d.campuses;
  var state = {
    campusId: (ctx.selectedCampusId !== 'all' && allowed.some(function (c) { return c.id === ctx.selectedCampusId; }))
      ? ctx.selectedCampusId : (allowed[0] && allowed[0].id) || '',
    batchId: ctx.activeId, classId: '', examName: '', includeUnpublished: false,
    sort: 'position', selected: {}, generated: null
  };

  function classesIn() {
    return d.classes.filter(function (c) { return c.campusId === state.campusId && c.sessionId === state.batchId; })
      .sort(function (a, b) { return (parseInt(a.name, 10) || 0) - (parseInt(b.name, 10) || 0) || String(a.section).localeCompare(String(b.section)); });
  }
  function classStudents() {
    return d.students.filter(function (s) { return s.classId === state.classId && s.status === 'active'; })
      .sort(function (a, b) { return (parseInt(a.rollNo, 10) || 0) - (parseInt(b.rollNo, 10) || 0) || a.name.localeCompare(b.name); });
  }
  function examGroups() {
    var groups = {};
    d.exams.filter(function (e) { return e.classId === state.classId; }).forEach(function (e) {
      var g = groups[e.name] = groups[e.name] || { name: e.name, exams: [], date: e.date, published: 0 };
      g.exams.push(e);
      if (e.date > g.date) g.date = e.date;
      if (e.status === 'published') g.published++;
    });
    return Object.keys(groups).map(function (k) { return groups[k]; })
      .filter(function (g) { return state.includeUnpublished || g.published > 0; })
      .sort(function (a, b) { return b.date.localeCompare(a.date) || a.name.localeCompare(b.name); });
  }
  function groupExams() {
    var g = examGroups().filter(function (x) { return x.name === state.examName; })[0];
    if (!g) return [];
    return g.exams.filter(function (e) { return state.includeUnpublished || e.status === 'published'; })
      .sort(function (a, b) {
        var an = (d.map.subjects[a.subjectId] || {}).name || '', bn = (d.map.subjects[b.subjectId] || {}).name || '';
        return an.localeCompare(bn);
      });
  }

  document.getElementById('content').innerHTML =
    U.pageHead('Award sheet', 'Pick a campus, class and exam, tick the students, then generate the position sheet for result announcement.') +
    '<div class="filters card card-pad">' +
      '<div class="field"><label for="aw-campus">Campus</label><select class="select" id="aw-campus"></select></div>' +
      '<div class="field"><label for="aw-batch">Batch</label><select class="select" id="aw-batch"></select></div>' +
      '<div class="field"><label for="aw-class">Class</label><select class="select" id="aw-class"></select></div>' +
      '<div class="field grow"><label for="aw-exam">Exam</label><select class="select" id="aw-exam"></select></div>' +
      '<div class="field"><label for="aw-sort">Sort by</label><select class="select" id="aw-sort">' +
        '<option value="position">Position</option><option value="roll">Roll number</option></select></div>' +
      '<label class="check" style="align-self:center"><input type="checkbox" id="aw-unpub"> Include unpublished exams</label>' +
    '</div>' +
    '<section class="card" style="margin-top:var(--s3)" id="aw-students"></section>' +
    '<div class="row" style="margin-top:var(--s3);flex-wrap:wrap">' +
      U.btn('Generate award sheet', { variant: 'primary', icon: 'grading', id: 'aw-gen' }) +
      U.btn('Print award sheet', { icon: 'results', id: 'aw-print' }) +
    '</div>' +
    '<section class="card" style="margin-top:var(--s3)" id="aw-out"></section>';

  var campusEl = document.getElementById('aw-campus'), batchEl = document.getElementById('aw-batch'),
      classEl = document.getElementById('aw-class'), examEl = document.getElementById('aw-exam'),
      sortEl = document.getElementById('aw-sort'), unpubEl = document.getElementById('aw-unpub'),
      studentsEl = document.getElementById('aw-students'), outEl = document.getElementById('aw-out');

  function fillSelectors() {
    campusEl.innerHTML = U.options(allowed, 'id', function (c) { return c.name; }, state.campusId);
    batchEl.innerHTML = U.options(d.sessions, 'id', function (b) { return b.name + (b.id === ctx.activeId ? ' (current)' : ''); }, state.batchId);
    var classes = classesIn();
    if (!classes.some(function (c) { return c.id === state.classId; })) state.classId = classes.length ? classes[0].id : '';
    classEl.innerHTML = classes.length
      ? U.options(classes, 'id', function (c) { return c.name + '-' + c.section; }, state.classId)
      : '<option value="">No classes</option>';
    var groups = examGroups();
    if (!groups.some(function (g) { return g.name === state.examName; })) state.examName = groups.length ? groups[0].name : '';
    examEl.innerHTML = groups.length ? groups.map(function (g) {
      var label = g.name + ' (' + g.published + '/' + g.exams.length + ' published)';
      return '<option value="' + h(g.name) + '"' + (g.name === state.examName ? ' selected' : '') + '>' + h(label) + '</option>';
    }).join('') : '<option value="">No ' + (state.includeUnpublished ? '' : 'published ') + 'exams for this class</option>';
  }

  function paintStudents() {
    var studs = classStudents();
    studs.forEach(function (s) { if (!(s.id in state.selected)) state.selected[s.id] = true; });
    if (!studs.length) { studentsEl.innerHTML = U.empty('students', 'No active students in this class', ''); return; }
    studentsEl.innerHTML =
      '<div class="table-toolbar"><b style="font-weight:500">Students (' +
        studs.filter(function (s) { return state.selected[s.id]; }).length + ' of ' + studs.length + ' selected)</b>' +
      '<div class="row" style="margin-left:auto">' + U.btn('Select all', { small: true, id: 'aw-all' }) +
      U.btn('Clear', { small: true, id: 'aw-none' }) + '</div></div>' +
      '<div class="table-wrap"><table class="table rowcards"><thead><tr><th>Student</th><th>Roll</th></tr></thead><tbody>' +
      studs.map(function (s) {
        return '<tr><td class="td-title" data-label="Student"><label class="check" style="display:inline-flex;align-items:center;gap:8px">' +
          '<input type="checkbox" data-aw-stu="' + h(s.id) + '"' + (state.selected[s.id] ? ' checked' : '') +
          ' aria-label="Include ' + h(s.name) + '">' + U.avatar(s.name) + '<span>' + h(s.name) + '</span></label></td>' +
          '<td data-label="Roll">' + h(s.rollNo || '-') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    studentsEl.querySelectorAll('[data-aw-stu]').forEach(function (cb) {
      cb.addEventListener('change', function () { state.selected[cb.dataset.awStu] = cb.checked; paintStudents(); });
    });
    document.getElementById('aw-all').addEventListener('click', function () {
      studs.forEach(function (s) { state.selected[s.id] = true; }); paintStudents();
    });
    document.getElementById('aw-none').addEventListener('click', function () {
      studs.forEach(function (s) { state.selected[s.id] = false; }); paintStudents();
    });
  }

  function compute() {
    var exams = groupExams();
    var studs = classStudents().filter(function (s) { return state.selected[s.id]; });
    var markOf = {};
    d.marks.forEach(function (m) { markOf[m.examId + '|' + m.studentId] = m; });
    var maxTotal = exams.reduce(function (a, e) { return a + (Number(e.totalMarks) || 0); }, 0);
    var rows = studs.map(function (s) {
      var cells = exams.map(function (e) {
        var m = markOf[e.id + '|' + s.id];
        if (!m) return { text: '-', value: 0 };
        if (m.absent) return { text: 'A', value: 0 };
        if (m.marks === null || m.marks === undefined) return { text: '-', value: 0 };
        return { text: String(m.marks), value: Number(m.marks) || 0 };
      });
      var total = cells.reduce(function (a, c) { return a + c.value; }, 0);
      var pct = maxTotal ? total / maxTotal * 100 : 0;
      return { s: s, cells: cells, total: total, pct: pct, grade: D.gradeFor(pct, d.gradingScale), position: 0 };
    });
    /* competition ranking: equal totals share a position, the next rank skips */
    var byTotal = rows.slice().sort(function (a, b) { return b.total - a.total; });
    byTotal.forEach(function (r, i) {
      r.position = (i > 0 && byTotal[i - 1].total === r.total) ? byTotal[i - 1].position : i + 1;
    });
    var avg = rows.length ? rows.reduce(function (a, r) { return a + r.pct; }, 0) / rows.length : 0;
    var sorted = rows.slice().sort(function (a, b) {
      if (state.sort === 'roll') return (parseInt(a.s.rollNo, 10) || 0) - (parseInt(b.s.rollNo, 10) || 0);
      return a.position - b.position || (parseInt(a.s.rollNo, 10) || 0) - (parseInt(b.s.rollNo, 10) || 0);
    });
    return { exams: exams, rows: sorted, maxTotal: maxTotal, avg: avg };
  }

  function sheetTable(gen, forPrint) {
    var cls = d.map.classes[state.classId];
    var head = '<tr><th>Position</th><th>Roll</th><th>Student</th>' +
      gen.exams.map(function (e) {
        return '<th class="' + (forPrint ? 'n' : 'num') + '">' + h((d.map.subjects[e.subjectId] || {}).name || 'Subject') +
          '<div class="small muted">/ ' + e.totalMarks + (e.status !== 'published' ? ' (' + h(e.status) + ')' : '') + '</div></th>';
      }).join('') +
      '<th class="' + (forPrint ? 'n' : 'num') + '">Total / ' + gen.maxTotal + '</th><th class="' + (forPrint ? 'n' : 'num') + '">%</th><th>Grade</th></tr>';
    var body = gen.rows.map(function (r) {
      return '<tr><td data-label="Position"><b style="font-weight:600">' + r.position + '</b></td>' +
        '<td data-label="Roll">' + h(r.s.rollNo || '-') + '</td>' +
        '<td class="td-title" data-label="Student">' + h(r.s.name) + '</td>' +
        r.cells.map(function (c, i) {
          return '<td class="' + (forPrint ? 'n' : 'num') + '" data-label="' + h((d.map.subjects[gen.exams[i].subjectId] || {}).name || 'Subject') + '">' + h(c.text) + '</td>';
        }).join('') +
        '<td class="' + (forPrint ? 'n' : 'num') + '" data-label="Total"><b style="font-weight:600">' + r.total + '</b></td>' +
        '<td class="' + (forPrint ? 'n' : 'num') + '" data-label="%">' + F.pct(r.pct) + '</td>' +
        '<td data-label="Grade">' + h(r.grade) + '</td></tr>';
    }).join('');
    return { head: head, body: body, cls: cls };
  }

  function paintSheet() {
    var gen = compute();
    state.generated = gen;
    if (!gen.exams.length) {
      outEl.innerHTML = U.empty('results', 'No exams to show', state.includeUnpublished
        ? 'This class has no exams yet.' : 'No published exams for this class. Tick "Include unpublished exams" to preview.');
      return;
    }
    if (!gen.rows.length) {
      outEl.innerHTML = U.empty('students', 'No students selected', 'Tick at least one student above.');
      return;
    }
    var cls = d.map.classes[state.classId];
    var t = sheetTable(gen, false);
    outEl.innerHTML =
      '<div class="table-toolbar"><b style="font-weight:500">' + h(state.examName) + ' | Class ' +
        h(cls ? cls.name + '-' + cls.section : '') + ' | ' + h(ctx.campusName(state.campusId)) + '</b>' +
      '<span class="small muted" style="margin-left:auto">Class average: <b>' + F.pct(gen.avg) + '</b> | ' + gen.rows.length + ' students</span></div>' +
      '<div class="table-wrap"><table class="table rowcards"><thead>' + t.head + '</thead><tbody>' + t.body + '</tbody></table></div>';
  }

  function refresh(resetSelection) {
    if (resetSelection) state.selected = {};
    fillSelectors(); paintStudents(); paintSheet();
  }

  campusEl.addEventListener('change', function () { state.campusId = campusEl.value; state.classId = ''; refresh(true); });
  batchEl.addEventListener('change', function () { state.batchId = batchEl.value; state.classId = ''; refresh(true); });
  classEl.addEventListener('change', function () { state.classId = classEl.value; state.examName = ''; refresh(true); });
  examEl.addEventListener('change', function () { state.examName = examEl.value; paintSheet(); });
  sortEl.addEventListener('change', function () { state.sort = sortEl.value; paintSheet(); });
  unpubEl.addEventListener('change', function () { state.includeUnpublished = unpubEl.checked; state.examName = ''; refresh(false); });

  document.getElementById('aw-gen').addEventListener('click', function () {
    paintSheet();
    var gen = state.generated, cls = d.map.classes[state.classId];
    if (!gen || !gen.exams.length || !gen.rows.length) return U.toast('Nothing to generate yet. Pick a class and exam first.', 'info');
    A.log('create', 'results', 'Generated award sheet for ' + state.examName + ', class ' +
      (cls ? cls.name + '-' + cls.section : '') + ' (' + ctx.campusName(state.campusId) + '), ' + gen.rows.length + ' students');
    U.toast('Award sheet generated for ' + gen.rows.length + ' students', 'success');
  });

  document.getElementById('aw-print').addEventListener('click', function () {
    var gen = compute(), cls = d.map.classes[state.classId];
    if (!gen.exams.length || !gen.rows.length) return U.toast('Generate the award sheet first.', 'info');
    var t = sheetTable(gen, true);
    var teacher = cls && d.map.teachers[cls.classTeacherId];
    U.print(
      U.docHeader(settings, 'Award sheet', state.examName) +
      '<div class="grid box"><div>Campus: <b>' + h(ctx.campusName(state.campusId)) + '</b></div>' +
      '<div>Class: <b>' + h(cls ? cls.name + '-' + cls.section : '') + '</b></div>' +
      '<div>Batch: <b>' + h(F.batchName(state.batchId)) + '</b></div>' +
      '<div>Date: <b>' + F.date(F.today()) + '</b></div>' +
      '<div>Students: <b>' + gen.rows.length + '</b></div>' +
      '<div>Class average: <b>' + F.pct(gen.avg) + '</b></div></div>' +
      '<table><thead>' + t.head + '</thead><tbody>' + t.body + '</tbody></table>' +
      '<div class="sig"><div>Class Teacher' + (teacher ? '<br>' + h(teacher.name) : '') + '</div><div>Principal</div></div>',
      'Award sheet');
  });

  refresh(true);
})();
