/* Public student registration page a parent opens from a registration link.
   No login. DEMO: reads and writes this browser's storage, like paper.html.
   With a backend the same token would be looked up on the server. */
(async function () {
  var S = ED.storage, F = ED.fmt, U = ED.ui, I = ED.icons, h = F.esc, D = ED.data;
  await ED.seed.ensure(); await D.initBatchMeta();
  var content = document.getElementById('content');
  var tok = new URLSearchParams(location.search).get('t');

  function header(school, sub) {
    return '<div class="card card-pad stack"><div class="row" style="gap:12px"><span class="sb-logo">' + I.svg('school', 18) + '</span>' +
      '<div><div style="font-weight:500">' + h(school) + '</div><div class="small muted">' + h(sub) + '</div></div></div></div>';
  }
  function closed(school, title, msg) {
    content.innerHTML = header(school || 'EduDesk', 'Student registration') +
      '<div class="card card-pad">' + U.empty('info', title, msg) + '</div>';
  }
  function findLink() {
    return tok ? S._readList('registrationLinks').filter(function (x) { return x.token === tok; })[0] || null : null;
  }
  function linkProblem(link) {
    if (!link) return ['This registration link is not valid', 'The address may be incomplete or copied wrongly. Please open the exact link the school sent you, or contact the school.'];
    if (!link.active) return ['Registration is closed', 'The school has switched this link off, so it no longer accepts registrations. Please contact the school.'];
    if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) return ['Registration is closed', 'This link expired on ' + F.date(link.expiresAt) + '. Please ask the school for a new registration link.'];
    return null;
  }

  var settings = await D.settings();
  var link = findLink(), problem = linkProblem(link);
  if (problem) return closed(settings.schoolName, problem[0], problem[1]);

  var d = await D.load(['classes', 'campuses', 'sessions', 'feePlans', 'students']);
  var cls = d.map.classes[link.classId], campus = d.map.campuses[link.campusId], batch = d.map.sessions[link.batchId];
  if (!cls || !batch) return closed(settings.schoolName, 'Registration is closed', 'The class for this link is no longer available. Please contact the school.');
  var classLabel = cls.name + '-' + cls.section;
  var campusName = campus ? campus.name : '';
  document.title = 'Student registration | ' + settings.schoolName;

  if (!ED.studentForm) return closed(settings.schoolName, 'Registration is unavailable', 'The registration form could not be loaded. Please try again later or contact the school.');

  content.innerHTML = header(settings.schoolName, 'Student registration') +
    '<div class="card card-pad stack"><div style="font-size:18px;font-weight:500">Register for class ' + h(classLabel) + '</div>' +
    '<div class="small muted">' + h(campusName) + ' | Batch ' + h(batch.name) + '</div>' +
    '<p class="small muted" style="margin:0">Fill in your child\'s details below. The roll number is given automatically when you submit.' +
    (link.expiresAt ? ' This link stays open until ' + h(F.date(link.expiresAt)) + '.' : '') + '</p></div>' +
    '<form class="card card-pad stack" id="reg-form" novalidate>' +
    ED.studentForm.fieldsHTML(d.feePlans, { hideFeePlan: true }) +
    '<div class="form-error" id="reg-error" role="alert" hidden></div>' +
    '<button type="submit" class="btn btn-primary" id="reg-submit" style="width:100%;justify-content:center">Register student</button>' +
    '<p class="small muted" style="margin:0;text-align:center">A WhatsApp confirmation will be queued to the parent number you enter.</p></form>';

  var form = document.getElementById('reg-form');
  ED.studentForm.wirePicture(form);
  var errEl = document.getElementById('reg-error'), submitBtn = document.getElementById('reg-submit');
  var submitting = false, done = false;

  function fail(msg) {
    errEl.textContent = msg; errEl.hidden = false;
    errEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (submitting || done) return;
    submitting = true;
    submitBtn.disabled = true; submitBtn.textContent = 'Registering...';
    errEl.hidden = true;
    try {
      /* the link may have been switched off or expired while the form was open */
      var fresh = findLink(), prob = linkProblem(fresh);
      if (prob) { closed(settings.schoolName, prob[0], prob[1]); return; }
      link = fresh;

      var values = await ED.studentForm.readValues(form);
      /* fee plan is never chosen on the public form: always Standard,
         even if the page was tampered with to add a plan select */
      values.feePlanId = 'fp-0';
      var students = await S.getAll('students');
      var sameBatch = students.filter(function (s) { return s.sessionId === link.batchId; });
      var error = ED.studentForm.validate(values, sameBatch);
      if (error) {
        fail(/b-?form/i.test(error)
          ? 'This child is already registered in batch ' + batch.name + ' with this B-form. If you think this is a mistake, please contact the school.'
          : error);
        return;
      }

      var maxRoll = Math.max.apply(null, [0].concat(students
        .filter(function (s) { return s.classId === link.classId; })
        .map(function (s) { return Number(s.rollNo) || 0; })));
      var rollNo = String(maxRoll + 1).padStart(2, '0');

      var rec = await S.insert('students', Object.assign({}, values, {
        personId: 'per-' + S.uid(), rollNo: rollNo, status: 'active', feePlanId: 'fp-0',
        classId: link.classId, sessionId: link.batchId, campusId: link.campusId,
        admissionDate: F.today(), source: 'registration-link', registrationLinkId: link.id,
        picture: values.picture || ''
      }));
      await S.update('registrationLinks', link.id, { registrations: (Number(link.registrations) || 0) + 1 });

      var number = ED.wa.normalizeNumber(values.parentWhatsapp, settings.whatsapp && settings.whatsapp.countryCode);
      var message = 'Assalam o Alaikum ' + (values.parentName || 'Parent') + ', registration of ' + values.name +
        ' in class ' + classLabel + ' (' + campusName + ') is done. Roll number ' + rollNo + '. - ' + settings.schoolName;
      await ED.wa.send({ studentId: rec.id, studentName: values.name, number: number, type: 'custom', message: message });
      var auditEntry = await ED.audit.log('create', 'student', 'Registered ' + values.name + ' in class ' + classLabel +
        ' (' + campusName + ', batch ' + batch.name + ', roll ' + rollNo + ') via registration link');
      /* public form: attribute it to the form (not whoever may be signed
         in on this browser) and stamp the link's campus on the entry */
      if (auditEntry && auditEntry.id) {
        await S.update('auditLog', auditEntry.id, {
          userId: null, userName: 'Registration form', role: '',
          campusId: link.campusId || '', campusName: campusName || ''
        });
      }

      done = true;
      content.innerHTML = header(settings.schoolName, 'Student registration') +
        '<div class="card card-pad stack" style="text-align:center;align-items:center">' +
        '<span class="sb-logo">' + I.svg('check', 18) + '</span>' +
        '<div style="font-size:20px;font-weight:500">Registration done</div>' +
        '<div>' + h(values.name) + ' is now registered in <b>class ' + h(classLabel) + '</b>' +
        (campusName ? ' (' + h(campusName) + ')' : '') + ', batch ' + h(batch.name) + '.</div>' +
        '<div class="small muted">Roll number</div><div style="font-size:28px;font-weight:500">' + h(rollNo) + '</div>' +
        '<div class="callout good" style="text-align:left">' + I.svg('whatsapp', 18) +
        '<span>A WhatsApp confirmation has been queued to ' + h(number || values.parentWhatsapp || 'the parent number') + '. Please keep this roll number for school records.</span></div></div>';
      window.scrollTo(0, 0);
    } catch (ex) {
      fail('Something went wrong and the registration was not saved. Please try again, or contact the school.');
    } finally {
      submitting = false;
      if (!done && document.body.contains(submitBtn)) { submitBtn.disabled = false; submitBtn.textContent = 'Register student'; }
    }
  });
})();
