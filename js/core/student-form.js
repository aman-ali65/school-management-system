/* Shared "new student" person fields, used by Promotion (add a brand-new
   student to the target class) and public registration.
   Only the person-level fields live here; batch / class / roll / status are
   decided by the caller. The optional picture is stored on the student
   record as student.picture (a compressed data URL, '' when none). */
(function () {
  window.ED = window.ED || {};
  var PERSON_FIELDS = ['name', 'gender', 'dob', 'address', 'parentName', 'fatherCnic', 'bForm', 'parentWhatsapp', 'feePlanId'];

  function F() { return ED.fmt; }
  function h(s) { return F().esc(s); }
  function el(root, id) {
    var scope = root && root.querySelector ? root : document;
    return scope.querySelector('#sf-' + id);
  }
  function field(id, label, control, hint, full) {
    return '<div class="field' + (full ? ' full' : '') + '"><label for="sf-' + id + '">' + label + '</label>' +
      control + (hint ? '<span class="hint">' + h(hint) + '</span>' : '') + '</div>';
  }

  /* Same fields, labels and order as the Students page add form.
     opts.hideFeePlan drops the fee plan select (public registration: a
     parent/child must not pick a plan; the caller forces 'fp-0'). */
  function fieldsHTML(feePlans, opts) {
    opts = opts || {};
    var plans = (feePlans && feePlans.length) ? feePlans : [{ id: 'fp-0', name: 'Standard', discountPercent: 0 }];
    var planOpts = plans.map(function (p) {
      return '<option value="' + h(p.id) + '">' +
        h(p.name + (p.discountPercent ? ' (' + p.discountPercent + '% off)' : '')) + '</option>';
    }).join('');
    return '<div class="form-grid">' +
      field('bForm', 'Student B-form (optional)',
        '<input class="input" id="sf-bForm" maxlength="15" placeholder="35202-1234567-1" autocomplete="off">') +
      field('fatherCnic', 'Father CNIC <span class="req">*</span>',
        '<input class="input" id="sf-fatherCnic" maxlength="15" placeholder="35202-1234567-1" autocomplete="off">',
        '13 digits. Used to find the student quickly.') +
      field('name', 'Student name <span class="req">*</span>',
        '<input class="input" id="sf-name" autocomplete="off">', '', true) +
      field('parentName', 'Father name <span class="req">*</span>',
        '<input class="input" id="sf-parentName" autocomplete="off">') +
      field('parentWhatsapp', 'Parent WhatsApp number <span class="req">*</span>',
        '<input class="input" id="sf-parentWhatsapp" type="tel" placeholder="+92 300 1234567" autocomplete="off">') +
      field('gender', 'Gender',
        '<select class="select" id="sf-gender"><option value="male">Male</option><option value="female">Female</option></select>') +
      field('dob', 'Date of birth',
        '<input class="input" id="sf-dob" type="date" max="' + h(F().today()) + '">') +
      field('address', 'Address',
        '<input class="input" id="sf-address" autocomplete="off">', '', true) +
      (opts.hideFeePlan ? '' : field('feePlanId', 'Fee plan',
        '<select class="select" id="sf-feePlanId">' + planOpts + '</select>')) +
      field('picture', 'Student picture (optional)',
        '<input class="input" id="sf-picture" type="file" accept="image/*">' +
        '<div id="sf-picture-preview"></div>') +
      '</div>';
  }

  /* Live preview of the chosen picture; also caches the compressed data URL
     on the input so readValues does not have to compress it twice. */
  function wirePicture(root) {
    var inp = el(root, 'picture');
    if (!inp || inp.dataset.sfWired) return;
    inp.dataset.sfWired = '1';
    inp.addEventListener('change', function () {
      var preview = el(root, 'picture-preview');
      inp._data = undefined;
      inp._file = null;
      if (!inp.files || !inp.files[0]) { if (preview) preview.innerHTML = ''; return; }
      var file = inp.files[0];
      ED.ui.compressImage(file, 700, 0.6).then(function (dataUrl) {
        if (!inp.files || inp.files[0] !== file) return; /* selection changed meanwhile */
        inp._data = dataUrl;
        inp._file = file;
        if (preview) {
          preview.innerHTML = '';
          var img = document.createElement('img');
          img.className = 'thumb';
          img.alt = 'Student picture preview';
          img.src = dataUrl;
          preview.appendChild(img);
        }
      }).catch(function () {
        inp.value = '';
        if (preview) preview.innerHTML = '';
        ED.ui.toast('That file is not an image.', 'danger');
      });
    });
  }

  /* PERSON_FIELDS + picture. CNIC / B-form come back formatted (35202-...). */
  async function readValues(root) {
    var values = {};
    PERSON_FIELDS.forEach(function (k) {
      var input = el(root, k);
      values[k] = input ? String(input.value || '').trim() : '';
    });
    values.fatherCnic = values.fatherCnic ? F().cnic(values.fatherCnic) : '';
    values.bForm = values.bForm ? F().cnic(values.bForm) : '';
    if (!values.gender) values.gender = 'male';
    if (!values.feePlanId) values.feePlanId = 'fp-0';
    var pic = el(root, 'picture');
    var file = pic && pic.files && pic.files[0];
    if (!file) values.picture = '';
    else if (pic._data && pic._file === file) values.picture = pic._data;
    else values.picture = await ED.ui.compressImage(file, 700, 0.6);
    return values;
  }

  /* Error string for the user, or null when the values are usable.
     existingStudents is only used for the duplicate B-form check. */
  function validate(values, existingStudents) {
    values = values || {};
    if (!String(values.name || '').trim()) return 'Student name is required.';
    if (!F().cnicOk(values.fatherCnic)) return 'Father CNIC must have 13 digits.';
    if (values.bForm && !F().cnicOk(values.bForm)) return 'B-form must have 13 digits, or leave it empty.';
    if (!String(values.parentName || '').trim()) return 'Father name is required.';
    if (!ED.data.phoneOk(values.parentWhatsapp)) return 'Enter a valid WhatsApp number with 10 to 15 digits.';
    if (values.bForm && (existingStudents || []).some(function (s) {
      return s && F().digits(s.bForm) && F().digits(s.bForm) === F().digits(values.bForm);
    })) return 'Another child already has this B-form.';
    return null;
  }

  /* Modal wrapper: resolves the values object, or null when cancelled. */
  function openAdd(opts) {
    opts = opts || {};
    var body = document.createElement('div');
    body.className = 'stack';
    body.innerHTML =
      (opts.note
        ? '<div class="callout">' + (ED.icons ? ED.icons.svg('info', 18) : '') +
          '<span>' + h(opts.note) + '</span></div>'
        : '') +
      fieldsHTML(opts.feePlans, { hideFeePlan: !!opts.hideFeePlan }) +
      '<div class="form-error" id="sf-error" role="alert" hidden></div>';
    wirePicture(body);
    var out = null;
    return ED.ui.modal({
      title: opts.title || 'Add new student',
      body: body,
      size: 'wide',
      actions: [
        { label: 'Cancel', variant: 'secondary', value: false },
        { label: opts.submitLabel || 'Add student', variant: 'primary', value: true, onClick: async function (box) {
          var err = box.querySelector('#sf-error');
          function fail(message) { err.textContent = message; err.hidden = false; return false; }
          err.hidden = true;
          var values;
          try { values = await readValues(box); }
          catch (e) { return fail('That file is not an image. Choose a picture, or leave it empty.'); }
          var problem = validate(values, opts.existingStudents);
          if (problem) return fail(problem);
          out = values;
        } }
      ]
    }).then(function (ok) { return ok === true ? out : null; });
  }

  ED.studentForm = {
    fieldsHTML: fieldsHTML,
    readValues: readValues,
    validate: validate,
    wirePicture: wirePicture,
    openAdd: openAdd
  };
})();
