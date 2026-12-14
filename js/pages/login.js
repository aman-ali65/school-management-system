(function () {
  var I = ED.icons;

  ED.seed.ensure().then(function () {
    var s = ED.auth.session();
    if (s) { location.replace(ED.auth.homeFor(s.role)); return; }
    init();
  });

  function init() {
    var form = document.getElementById('login-form');
    var email = document.getElementById('email');
    var pw = document.getElementById('password');
    var remember = document.getElementById('remember');
    var err = document.getElementById('login-error');
    var btn = document.getElementById('login-btn');
    var tfField = document.getElementById('twofactor-field');
    var tfCode = document.getElementById('twofactor-code');
    var tfBack = document.getElementById('twofactor-back');
    var credFields = ['email-field', 'password-field', 'remember-field', 'demo-box']
      .map(function (id) { return document.getElementById(id); }).filter(Boolean);
    var awaitingCode = false;
    /* Once the password is accepted and 2FA is on, the credential form is
       replaced by the code form: no way forward without the code. */
    function showCodeStep() {
      awaitingCode = true;
      credFields.forEach(function (el) { el.hidden = true; });
      tfField.hidden = false;
      tfBack.hidden = false;
      btn.textContent = 'Verify code and sign in';
      tfCode.value = '';
      tfCode.focus();
    }
    function showCredentialStep() {
      awaitingCode = false;
      credFields.forEach(function (el) { el.hidden = false; });
      tfField.hidden = true;
      tfBack.hidden = true;
      tfCode.value = '';
      btn.textContent = 'Sign in';
      err.hidden = true;
      pw.focus();
    }
    tfBack.addEventListener('click', showCredentialStep);
    var toggle = document.getElementById('toggle-pw');
    var cycle = document.getElementById('theme-cycle');

    document.getElementById('login-logo').innerHTML = I.svg('school', 18);
    toggle.innerHTML = I.svg('eye', 18);

    /* theme: light -> dark -> system */
    var ORDER = ['light', 'dark', 'system'];
    var ICON = { light: 'sun', dark: 'moon', system: 'monitor' };
    function paintTheme() {
      var c = ED.theme.get();
      cycle.innerHTML = I.svg(ICON[c], 18);
      cycle.title = 'Theme: ' + c;
    }
    cycle.addEventListener('click', function () {
      ED.theme.set(ORDER[(ORDER.indexOf(ED.theme.get()) + 1) % ORDER.length]);
      paintTheme();
    });
    paintTheme();

    toggle.addEventListener('click', function () {
      var show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      toggle.innerHTML = I.svg(show ? 'eyeOff' : 'eye', 18);
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });

    var DEMO = {
      superadmin: ['super@edudesk.pk', 'super123'],
      admin: ['admin@edudesk.pk', 'admin123'],
      teacher: ['teacher@edudesk.pk', 'teacher123'],
      student: ['student@edudesk.pk', 'student123'],
      parent: ['', 'parent123']
    };
    document.querySelectorAll('[data-fill]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = DEMO[b.dataset.fill] || DEMO.admin;
        email.value = d[0];
        pw.value = d[1];
        err.hidden = true;
        if (b.dataset.fill === 'parent') {
          /* the demo parent's CNIC comes from the seeded/migrated user record */
          ED.storage.getAll('users').then(function (users) {
            var u = users.filter(function (x) { return x.role === 'parent' && x.cnic; })[0];
            if (u) email.value = u.cnic;
            pw.focus();
          });
        } else pw.focus();
      });
    });

    document.getElementById('reset-demo').addEventListener('click', function (e) {
      e.preventDefault();
      ED.ui.confirm({
        title: 'Reset demo data',
        message: 'This deletes everything saved in this browser and loads the demo data again.',
        confirmLabel: 'Reset data', danger: true
      }).then(function (ok) {
        if (ok) { ED.seed.reset(); ED.ui.toast('Demo data restored', 'success'); }
      });
    });

    function showError(msg, field) {
      err.textContent = msg;
      err.hidden = false;
      email.removeAttribute('aria-invalid'); pw.removeAttribute('aria-invalid');
      if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      err.hidden = true;
      if (!email.value.trim()) return showError('Enter your email or CNIC.', email);
      if (!pw.value) return showError('Enter your password.', pw);

      btn.setAttribute('aria-busy', 'true');
      btn.textContent = 'Signing in...';
      ED.auth.login(email.value, pw.value, remember.checked, awaitingCode ? tfCode.value : '').then(function (r) {
        if (!r.ok) {
          btn.removeAttribute('aria-busy');
          if (r.needsTwoFactor) {
            if (!awaitingCode) showCodeStep();
            else btn.textContent = 'Verify code and sign in';
            return showError(r.error, tfCode);
          }
          btn.textContent = 'Sign in';
          return showError(r.error, pw);
        }
        location.href = ED.auth.homeFor(r.session.role);
      });
    });
  }
})();
