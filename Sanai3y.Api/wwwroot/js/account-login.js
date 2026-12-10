// Sanai3y.Api/wwwroot/js/account-login.js
// Login page: POST auth/login, then SanaiAuth.afterLogin (stores the session and redirects).
(function () {
  'use strict';

  var returnUrl = SanaiAuth.safeReturnUrl(SanaiUi.queryParam('returnUrl'));
  if (SanaiAuth.isLoggedIn()) { window.location.replace(returnUrl || '/'); return; }

  var form = document.getElementById('login-form');
  var submit = document.getElementById('login-submit');

  // Keep the returnUrl when moving to the register page.
  if (returnUrl) {
    document.getElementById('to-register').href += '?returnUrl=' + encodeURIComponent(returnUrl);
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    SanaiUi.clearError('#login-error');
    if (!form.reportValidity()) return;

    SanaiUi.setBusy(submit, true, 'جارٍ الدخول…');
    try {
      var result = await SanaiApi.post('auth/login', {
        email: form.email.value.trim(),
        password: form.password.value
      });
      SanaiAuth.afterLogin(result, returnUrl); // navigates away
    } catch (err) {
      SanaiUi.showError('#login-error', err);
      SanaiUi.setBusy(submit, false);
    }
  });
})();
