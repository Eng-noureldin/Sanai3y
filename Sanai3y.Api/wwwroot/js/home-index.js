// Sanai3y.Api/wwwroot/js/home-index.js
// Home page: fills the search form (cities, districts, professions) from the API.
// The form is a plain GET to /workers?city=&district=&profession= (ids).
(function () {
  'use strict';

  var form = document.getElementById('home-search');
  var city = document.getElementById('home-city');
  var profession = document.getElementById('home-profession');

  async function init() {
    try {
      await SanaiUi.bindCityDistrict(city, '#home-district', {
        cityPlaceholder: 'اختر المدينة',
        districtPlaceholder: 'كل الأحياء'
      });
      SanaiUi.fillSelect(profession, await SanaiUi.lookups.professions(), { placeholder: 'كل المهن' });
    } catch (err) {
      SanaiUi.showError('#home-error', err);
    }
  }

  form.addEventListener('submit', function (e) {
    SanaiUi.clearError('#home-error');
    if (!city.value) {
      e.preventDefault();
      SanaiUi.showError('#home-error', new Error('اختر المدينة أولاً لعرض الصنايعية.'));
      return;
    }
    // Do not send empty filters in the URL.
    Array.prototype.forEach.call(form.querySelectorAll('select'), function (s) {
      if (!s.value) s.disabled = true;
    });
  });

  init();
})();
