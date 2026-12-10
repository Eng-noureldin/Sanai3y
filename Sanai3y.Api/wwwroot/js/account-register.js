// Sanai3y.Api/wwwroot/js/account-register.js
// Register page: POST auth/register { fullName, email, phoneNumber, password, role } -> AuthResultDto.
(function () {
  'use strict';

  var returnUrl = SanaiAuth.safeReturnUrl(SanaiUi.queryParam('returnUrl'));
  if (SanaiAuth.isLoggedIn()) { window.location.replace(returnUrl || '/'); return; }

  var form = document.getElementById('register-form');
  var submit = document.getElementById('register-submit');

  if (returnUrl) {
    document.getElementById('to-login').href += '?returnUrl=' + encodeURIComponent(returnUrl);
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    SanaiUi.clearError('#register-error');

    var phone = form.phoneNumber.value.trim();
    if (!form.reportValidity()) return;
    if (!/^\+?\d{10,15}$/.test(phone)) {
      SanaiUi.showError('#register-error', new Error('اكتب رقم موبايل صحيحاً من 10 إلى 15 رقماً.'));
      return;
    }

    SanaiUi.setBusy(submit, true, 'جارٍ إنشاء الحساب…');
    try {
      var result = await SanaiApi.post('auth/register', {
        fullName: form.fullName.value.trim(),
        email: form.email.value.trim(),
        phoneNumber: phone,
        password: form.password.value,
        role: Number(form.role.value) // 1 = Customer, 2 = Worker
      });
      // A new worker's next step is verification (unless they came from another page).
      var next = returnUrl || (Number(form.role.value) === 2 ? '/worker/verification' : null);
      SanaiAuth.afterLogin(result, next); // navigates away
    } catch (err) {
      SanaiUi.showError('#register-error', err); // several validation messages are shown as a list
      SanaiUi.setBusy(submit, false);
    }
  });
})();
