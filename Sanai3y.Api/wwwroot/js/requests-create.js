// Sanai3y.Api/wwwroot/js/requests-create.js
// Post a request: POST requests (multipart) with professionId, districtId, description and up to 3 photos.
(function () {
  'use strict';

  var MAX_PHOTOS = 3;
  var MAX_BYTES = 5 * 1024 * 1024;
  var ALLOWED = /\.(jpe?g|png)$/i;

  var form = document.getElementById('create-form');
  var submit = document.getElementById('create-submit');
  var photosInput = document.getElementById('c-photos');
  var photosList = document.getElementById('c-photos-list');
  var esc = SanaiUi.escapeHtml;

  function photoProblem() {
    var files = Array.prototype.slice.call(photosInput.files || []);
    if (files.length > MAX_PHOTOS) return 'الحد الأقصى ' + MAX_PHOTOS + ' صور.';
    for (var i = 0; i < files.length; i++) {
      if (!ALLOWED.test(files[i].name)) return 'الصورة «' + files[i].name + '»: الصيغة المسموحة JPG أو PNG فقط.';
      if (files[i].size > MAX_BYTES) return 'الصورة «' + files[i].name + '»: الحجم الأقصى 5 ميجابايت.';
    }
    return null;
  }

  photosInput.addEventListener('change', function () {
    var files = Array.prototype.slice.call(photosInput.files || []);
    photosList.innerHTML = files.map(function (f) { return '<li>' + esc(f.name) + '</li>'; }).join('');
    photosList.hidden = files.length === 0;
    var problem = photoProblem();
    if (problem) SanaiUi.showError('#create-error', new Error(problem)); else SanaiUi.clearError('#create-error');
  });

  async function init() {
    try {
      await SanaiUi.bindCityDistrict('#c-city', '#c-district', {
        cityPlaceholder: 'اختر المدينة',
        districtPlaceholder: 'اختر الحي'
      });
      SanaiUi.fillSelect('#c-profession', await SanaiUi.lookups.professions(), { placeholder: 'اختر نوع الخدمة' });
    } catch (err) {
      SanaiUi.showError('#create-error', err);
    }
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    SanaiUi.clearError('#create-error');

    var description = form.description.value.trim();
    var problem = null;
    if (!form.professionId.value) problem = 'اختر نوع الخدمة.';
    else if (!document.getElementById('c-city').value) problem = 'اختر المدينة.';
    else if (!form.districtId.value) problem = 'اختر الحي.';
    else if (!description) problem = 'اكتب وصفاً للمشكلة.';
    else problem = photoProblem();
    if (problem) { SanaiUi.showError('#create-error', new Error(problem)); return; }

    var data = new FormData();
    data.append('professionId', form.professionId.value);
    data.append('districtId', form.districtId.value);
    data.append('description', description);
    Array.prototype.forEach.call(photosInput.files || [], function (f) { data.append('photos', f); });

    SanaiUi.setBusy(submit, true, 'جارٍ النشر…');
    try {
      var res = await SanaiApi.post('requests', data);
      var id = res && typeof res === 'object' ? (res.id || res.requestId) : res;
      window.location.assign(id && !isNaN(Number(id)) ? '/requests/' + Number(id) : '/requests/mine'); // leaves the page
    } catch (err) {
      SanaiUi.showError('#create-error', err);
      SanaiUi.setBusy(submit, false);
    }
  });

  init();
})();
