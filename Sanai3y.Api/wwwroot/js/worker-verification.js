// Sanai3y.Api/wwwroot/js/worker-verification.js
// Worker verification: shows the status (GET workers/me) and uploads the two photos
// (POST workers/me/verification, multipart: idPhoto + selfie).
(function () {
  'use strict';

  var MAX_BYTES = 5 * 1024 * 1024;
  var ALLOWED = /\.(jpe?g|png)$/i;

  var STATE_TEXT = {
    NotSubmitted: 'ارفع صورة بطاقتك وصورة سيلفي معها ليراجع المشرف حسابك. لن تظهر في البحث ولن تصلك طلبات قبل التوثيق.',
    Pending: 'استلمنا صورك وهي قيد المراجعة. سيصلك إشعار عند اتخاذ القرار.',
    Approved: 'تم توثيق حسابك. أصبحت تظهر في البحث ويمكنك استقبال الطلبات وإرسال العروض.',
    Rejected: 'تم رفض التوثيق. صحّح السبب المذكور وارفع الصور من جديد.'
  };
  var NOTICE_CLASS = { NotSubmitted: '', Pending: 's3-notice--warn', Approved: 's3-notice--ok', Rejected: 's3-notice--bad' };

  var form = document.getElementById('verif-form');
  var submit = document.getElementById('verif-submit');
  var box = document.getElementById('verif-status');

  function checkFile(input, label) {
    var file = input.files && input.files[0];
    if (!file) return label + ': اختر ملفاً.';
    if (!ALLOWED.test(file.name)) return label + ': الصيغة المسموحة JPG أو PNG فقط.';
    if (file.size > MAX_BYTES) return label + ': الحجم الأقصى 5 ميجابايت.';
    return null;
  }

  async function load() {
    SanaiUi.clearError('#verif-error');
    try {
      var me = await SanaiApi.get('workers/me');
      var state = SanaiUi.enumName('verification', me.verificationStatus) || 'NotSubmitted';

      box.className = 's3-notice ' + NOTICE_CLASS[state];
      document.getElementById('verif-badge').innerHTML = SanaiUi.badge('verification', state);
      document.getElementById('verif-message').textContent = STATE_TEXT[state];

      var reason = document.getElementById('verif-reason');
      reason.hidden = !(state === 'Rejected' && me.rejectReason);
      if (!reason.hidden) reason.textContent = 'سبب الرفض: ' + me.rejectReason;

      document.getElementById('verif-next').hidden = state !== 'Approved';
      box.hidden = false;
      form.hidden = !(state === 'NotSubmitted' || state === 'Rejected');
    } catch (err) {
      SanaiUi.showError('#verif-error', err);
    }
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    SanaiUi.clearError('#verif-error');

    var problem = checkFile(form.idPhoto, 'صورة البطاقة') || checkFile(form.selfie, 'صورة السيلفي');
    if (problem) { SanaiUi.showError('#verif-error', new Error(problem)); return; }

    var data = new FormData();
    data.append('idPhoto', form.idPhoto.files[0]);
    data.append('selfie', form.selfie.files[0]);

    SanaiUi.setBusy(submit, true, 'جارٍ الرفع…');
    try {
      await SanaiApi.post('workers/me/verification', data);
      form.reset();
      SanaiUi.toast('تم رفع الصور. حسابك الآن قيد المراجعة.');
      await load();
    } catch (err) {
      SanaiUi.showError('#verif-error', err);
    } finally {
      SanaiUi.setBusy(submit, false);
    }
  });

  load();
})();
