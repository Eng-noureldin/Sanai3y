// Sanai3y.Api/wwwroot/js/worker-profile.js
// Worker profile editor. Load: GET workers/me. Save: PUT workers/me (JSON) with
// { bio, experienceYears, isAvailable, cityId, districtIds[], professionIds[] }.
// WorkerProfileDto must expose cityId / districtIds / professionIds to pre-select the choices.
// If the API does not send them yet, the page asks the worker to choose again (nothing is saved silently).
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var form = document.getElementById('profile-form');
  var citySel = document.getElementById('p-city');
  var districtsBox = document.getElementById('p-districts');
  var professionsBox = document.getElementById('p-professions');
  var submit = document.getElementById('profile-submit');

  function renderChecks(box, name, items, selected) {
    var chosen = (selected || []).map(String);
    box.innerHTML = (items || []).map(function (item) {
      return '<label class="s3-check"><input type="checkbox" name="' + name + '" value="' + esc(item.id) + '"' +
        (chosen.indexOf(String(item.id)) !== -1 ? ' checked' : '') + ' /> <span>' + esc(item.name) + '</span></label>';
    }).join('');
  }
  function checked(box) {
    return Array.prototype.map.call(box.querySelectorAll('input:checked'), function (i) { return Number(i.value); });
  }

  // Reads the ids the API sent. Accepts districtIds / professionIds, or lists of { id, name } objects.
  function readIds(profile, idsKey, listKey) {
    if (Array.isArray(profile[idsKey])) return profile[idsKey].map(String);
    var list = profile[listKey];
    if (Array.isArray(list) && (list.length === 0 || (typeof list[0] === 'object' && list[0] && list[0].id !== undefined))) {
      return list.map(function (x) { return String(x.id); });
    }
    return null;
  }
  function readCityId(profile) {
    if (profile.cityId !== undefined && profile.cityId !== null) return String(profile.cityId);
    if (profile.city && typeof profile.city === 'object' && profile.city.id !== undefined) return String(profile.city.id);
    return null;
  }

  async function loadDistricts(cityId, selected) {
    if (!cityId) { districtsBox.innerHTML = '<p class="s3-hint">اختر المدينة أولاً.</p>'; return; }
    var items = await SanaiUi.lookups.districts(cityId);
    if (!items.length) { districtsBox.innerHTML = '<p class="s3-hint">لا توجد أحياء متاحة في هذه المدينة.</p>'; return; }
    renderChecks(districtsBox, 'districtIds', items, selected);
  }

  async function init() {
    try {
      var results = await Promise.all([SanaiApi.get('workers/me'), SanaiUi.lookups.cities(), SanaiUi.lookups.professions()]);
      var me = results[0];

      // Verification banner
      var state = SanaiUi.enumName('verification', me.verificationStatus) || 'NotSubmitted';
      document.getElementById('profile-badge').innerHTML = SanaiUi.badge('verification', state);
      var text = document.getElementById('profile-status-text');
      if (state === 'Approved') {
        text.textContent = 'حسابك موثّق وتظهر في نتائج البحث.';
      } else {
        text.innerHTML = 'ملفك لن يظهر للعملاء قبل التوثيق. <a href="/worker/verification">أكمل التوثيق</a>';
      }
      document.getElementById('profile-status').hidden = false;

      // Form values
      var cityId = readCityId(me);
      var districtIds = readIds(me, 'districtIds', 'districts');
      var professionIds = readIds(me, 'professionIds', 'professions');
      var known = cityId !== null && districtIds !== null && professionIds !== null;
      if (!known) {
        console.warn('WorkerProfileDto is missing cityId / districtIds / professionIds; asking the worker to choose again.');
        document.getElementById('profile-notice').hidden = false;
      }

      form.bio.value = me.bio || '';
      form.experienceYears.value = me.experienceYears !== undefined && me.experienceYears !== null ? me.experienceYears : 0;
      form.isAvailable.checked = me.isAvailable !== false;

      SanaiUi.fillSelect(citySel, results[1], { placeholder: 'اختر المدينة', selected: known ? cityId : null });
      renderChecks(professionsBox, 'professionIds', results[2], known ? professionIds : []);
      await loadDistricts(known ? cityId : '', known ? districtIds : []);

      citySel.addEventListener('change', function () {
        loadDistricts(citySel.value, []).catch(function (e) { SanaiUi.toast(e.message, 'error'); });
      });
      form.hidden = false;
    } catch (err) {
      SanaiUi.showError('#profile-error', err);
    }
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    SanaiUi.clearError('#profile-error');

    var years = Number(form.experienceYears.value);
    var districtIds = checked(districtsBox);
    var professionIds = checked(professionsBox);
    var problem = null;
    if (!citySel.value) problem = 'اختر المدينة.';
    else if (!districtIds.length) problem = 'اختر حياً واحداً على الأقل تخدمه.';
    else if (!professionIds.length) problem = 'اختر مهنة واحدة على الأقل.';
    else if (!Number.isInteger(years) || years < 0) problem = 'اكتب سنوات الخبرة كرقم صحيح من صفر فأكثر.';
    if (problem) { SanaiUi.showError('#profile-error', new Error(problem)); return; }

    SanaiUi.setBusy(submit, true, 'جارٍ الحفظ…');
    try {
      await SanaiApi.put('workers/me', {
        bio: form.bio.value.trim(),
        experienceYears: years,
        isAvailable: form.isAvailable.checked,
        cityId: Number(citySel.value),
        districtIds: districtIds,
        professionIds: professionIds
      });
      document.getElementById('profile-notice').hidden = true;
      SanaiUi.toast('تم حفظ الملف الشخصي.');
    } catch (err) {
      SanaiUi.showError('#profile-error', err);
    } finally {
      SanaiUi.setBusy(submit, false);
    }
  });

  init();
})();
