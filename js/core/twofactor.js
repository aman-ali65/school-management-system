/* Two-factor authentication UI mockup (demo only).
   There is no backend, so there is no real secret: the QR-style pattern is
   decorative, the manual key is a demo string, and any 6-digit code is
   accepted. Real authenticator verification must come from the backend. */
(function () {
  var F = ED.fmt, U = ED.ui, I = ED.icons, h = F.esc;

  function qrSvg(seedText) {
    /* deterministic QR-looking pattern (not a real QR code) */
    var seed = 0, i;
    for (i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) % 2147483647;
    function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
    var n = 21, cell = 7, rects = '';
    function finder(x, y) {
      return '<rect x="' + x * cell + '" y="' + y * cell + '" width="' + 7 * cell + '" height="' + 7 * cell + '" fill="#111"/>' +
        '<rect x="' + (x + 1) * cell + '" y="' + (y + 1) * cell + '" width="' + 5 * cell + '" height="' + 5 * cell + '" fill="#fff"/>' +
        '<rect x="' + (x + 2) * cell + '" y="' + (y + 2) * cell + '" width="' + 3 * cell + '" height="' + 3 * cell + '" fill="#111"/>';
    }
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var inFinder = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
      if (!inFinder && rnd() > 0.52) rects += '<rect x="' + x * cell + '" y="' + y * cell + '" width="' + cell + '" height="' + cell + '" fill="#111"/>';
    }
    return '<svg width="' + n * cell + '" height="' + n * cell + '" viewBox="0 0 ' + n * cell + ' ' + n * cell + '" role="img" aria-label="Demo QR code placeholder" style="background:#fff;border:1px solid var(--border);border-radius:8px;max-width:100%;height:auto">' +
      rects + finder(0, 0) + finder(n - 7, 0) + finder(0, n - 7) + '</svg>';
  }

  function codeField(id) {
    return '<div class="field"><label for="' + id + '">6-digit code</label>' +
      '<input class="input" id="' + id + '" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" style="letter-spacing:4px;text-align:center;font-size:18px">' +
      '<span class="hint">Demo only: any 6 digits are accepted. Real authenticator verification needs a backend.</span></div>' +
      '<div class="form-error" id="' + id + '-err" role="alert" hidden></div>';
  }
  function readCode(box, id) {
    var v = box.querySelector('#' + id).value.trim(), err = box.querySelector('#' + id + '-err');
    if (!/^\d{6}$/.test(v)) { err.textContent = 'Enter a 6-digit code (demo: any 6 digits).'; err.hidden = false; return null; }
    err.hidden = true; return v;
  }

  function currentUser(session) {
    return ED.storage.getById('users', session.userId);
  }
  function setEnabled(session, on) {
    return ED.storage.update('users', session.userId, { twoFactorDemo: !!on }).then(function () {
      if (ED.audit) ED.audit.log('update', 'users', (on ? 'Enabled' : 'Disabled') + ' two-factor authentication (demo) for ' + session.name);
    });
  }

  function openEnable(session, done) {
    var body = '<div class="stack">' +
      '<div class="callout warn">' + I.svg('info', 18) + '<span><b>Demo only.</b> This is a UI mockup: the QR pattern is not a real secret and any 6-digit code works. Real authenticator setup needs a backend.</span></div>' +
      '<p class="muted">Scan this with an authenticator app (demo placeholder), or enter the manual key:</p>' +
      '<div style="text-align:center">' + qrSvg(session.email || session.name || 'edudesk') + '</div>' +
      '<div class="field"><label>Manual key (demo)</label><input class="input" readonly value="EDUD ESKD EMO2 FA00 0000" aria-label="Demo manual key"></div>' +
      codeField('tf-code') + '</div>';
    U.modal({
      title: 'Set up two-factor authentication', body: body,
      actions: [
        { label: 'Cancel', variant: 'secondary', value: false },
        { label: 'Verify and enable', variant: 'primary', value: true, onClick: function (box) {
          if (!readCode(box, 'tf-code')) return false;
          return setEnabled(session, true).then(function () {
            U.toast('Two-factor authentication enabled (demo). You will be asked for a code at sign-in.', 'success');
            if (done) done(true);
          });
        } }
      ]
    });
  }

  function openDisable(session, done) {
    var body = '<div class="stack"><p>Enter a 6-digit code to turn two-factor authentication off for your account.</p>' + codeField('tf-off-code') + '</div>';
    U.modal({
      title: 'Turn off two-factor authentication', body: body,
      actions: [
        { label: 'Cancel', variant: 'secondary', value: false },
        { label: 'Turn off', variant: 'danger', value: true, onClick: function (box) {
          if (!readCode(box, 'tf-off-code')) return false;
          return setEnabled(session, false).then(function () {
            U.toast('Two-factor authentication turned off', 'success');
            if (done) done(false);
          });
        } }
      ]
    });
  }

  /* Renders the 2FA card section into el for the signed-in user. */
  function render(el, session) {
    if (!el) return;
    function paint(on) {
      el.innerHTML = '<h3 style="margin-bottom:4px">Two-factor authentication</h3>' +
        '<div class="row-between" style="padding:10px 0"><div><div>' +
        (on ? 'Enabled for your account ' + U.badge('On', 'present') : 'Not enabled for your account') +
        '</div><div class="small muted">Authenticator app code at sign-in. Demo mockup: any 6-digit code is accepted; real verification needs a backend.</div></div>' +
        (on ? '<button type="button" class="btn btn-secondary" id="tf-disable">Turn off</button>'
            : '<button type="button" class="btn btn-primary" id="tf-enable">Set up</button>') + '</div>';
      var en = el.querySelector('#tf-enable'), dis = el.querySelector('#tf-disable');
      if (en) en.addEventListener('click', function () { openEnable(session, paint); });
      if (dis) dis.addEventListener('click', function () { openDisable(session, paint); });
    }
    currentUser(session).then(function (u) { paint(!!(u && u.twoFactorDemo)); });
  }

  /* Shared entry point for every role (account menu, Settings, profile):
     opens setup when off, turn-off (code required) when on. */
  function open(session, done) {
    return currentUser(session).then(function (u) {
      if (u && u.twoFactorDemo) openDisable(session, done);
      else openEnable(session, done);
    });
  }
  function isEnabled(session) {
    return currentUser(session).then(function (u) { return !!(u && u.twoFactorDemo); });
  }

  window.ED = window.ED || {};
  ED.twoFactor = { render: render, open: open, isEnabled: isEnabled, openEnable: openEnable, openDisable: openDisable };
})();
