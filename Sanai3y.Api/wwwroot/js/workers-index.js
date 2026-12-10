// Sanai3y.Api/wwwroot/js/workers-index.js
// Worker search results. URL: /workers?city=&district=&profession=&page=  (values are ids).
// API: GET workers -> PagedResult<WorkerListItemDto> (approved, available workers, best rating first).
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var PLACEHOLDER = '/img/worker-placeholder.svg';

  // Query-string names read by GET /api/workers (WorkerQueryDto). If Swagger shows other names, change them here only.
  var API = { city: 'cityId', district: 'districtId', profession: 'professionId', page: 'page' };

  var q = {
    city: SanaiUi.queryParam('city') || '',
    district: SanaiUi.queryParam('district') || '',
    profession: SanaiUi.queryParam('profession') || '',
    page: Math.max(1, parseInt(SanaiUi.queryParam('page'), 10) || 1)
  };

  var form = document.getElementById('filters');
  var citySel = document.getElementById('f-city');
  var districtSel = document.getElementById('f-district');
  var professionSel = document.getElementById('f-profession');
  var list = document.getElementById('results');
  var pager = document.getElementById('pager');
  var count = document.getElementById('results-count');

  function num(n) { return new Intl.NumberFormat('ar-EG').format(n); }
  function label(x) { return typeof x === 'string' ? x : (x && x.name) || ''; }
  function labels(arr) { return (arr || []).map(label).filter(Boolean); }
  function photo(url) {
    if (!url) return PLACEHOLDER;
    return /^(https?:)?\//.test(url) ? url : '/' + url;
  }

  function pageUrl(page) {
    var p = new URLSearchParams();
    if (q.city) p.set('city', q.city);
    if (q.district) p.set('district', q.district);
    if (q.profession) p.set('profession', q.profession);
    if (page > 1) p.set('page', page);
    return '/workers?' + p.toString();
  }

  function renderCard(w) {
    var id = w.id || w.userId;
    var professions = labels(w.professions).join('، ');
    var meta = [];
    if (w.experienceYears !== undefined && w.experienceYears !== null) meta.push('<span>خبرة ' + esc(num(w.experienceYears)) + ' سنة</span>');
    if (w.completedJobsCount) meta.push('<span>' + esc(num(w.completedJobsCount)) + ' عمل مكتمل</span>');
    var rating = Number(w.avgRating) > 0
      ? '★ ' + SanaiUi.formatRating(w.avgRating) + ' (' + num(w.ratingCount || 0) + ' تقييم)'
      : 'لا توجد تقييمات بعد';

    return '<li><a class="s3-card" href="/workers/' + encodeURIComponent(id) + '">' +
      '<img class="s3-avatar" src="' + esc(photo(w.photoUrl)) + '" alt="" loading="lazy" />' +
      '<div class="s3-card__body">' +
        '<h2 class="s3-card__title">' + esc(w.fullName) + '</h2>' +
        (professions ? '<div>' + esc(professions) + '</div>' : '') +
        '<div class="s3-rating">' + esc(rating) + '</div>' +
        (meta.length ? '<div class="s3-meta">' + meta.join('') + '</div>' : '') +
      '</div></a></li>';
  }

  function renderPager(result) {
    var pageSize = result.pageSize || 10;
    var pages = Math.ceil((result.totalCount || 0) / pageSize);
    if (pages <= 1) { pager.hidden = true; return; }
    var page = result.page || q.page;
    pager.innerHTML =
      '<a href="' + esc(pageUrl(page - 1)) + '" rel="prev"' + (page <= 1 ? ' aria-disabled="true"' : '') + '>السابق</a>' +
      '<span>صفحة ' + esc(num(page)) + ' من ' + esc(num(pages)) + '</span>' +
      '<a href="' + esc(pageUrl(page + 1)) + '" rel="next"' + (page >= pages ? ' aria-disabled="true"' : '') + '>التالي</a>';
    pager.hidden = false;
  }

  async function loadResults() {
    if (!q.city) {
      list.innerHTML = '<li class="s3-empty">اختر المدينة ثم اضغط «تحديث النتائج» لعرض الصنايعية.</li>';
      return;
    }
    list.innerHTML = '<li class="s3-empty">جارٍ التحميل…</li>';
    var query = {};
    query[API.city] = q.city;
    query[API.district] = q.district;
    query[API.profession] = q.profession;
    query[API.page] = q.page;
    try {
      var result = await SanaiApi.get('workers', query);
      var items = (result && result.items) || [];
      count.textContent = num((result && result.totalCount) || 0) + ' نتيجة';
      if (!items.length) {
        list.innerHTML = '<li class="s3-empty">لا يوجد صنايعية موثّقون مطابقون الآن. جرّب حياً آخر أو اختر «كل المهن».</li>';
        pager.hidden = true;
        return;
      }
      list.innerHTML = items.map(renderCard).join('');
      renderPager(result);
    } catch (err) {
      list.innerHTML = '';
      count.textContent = '';
      pager.hidden = true;
      SanaiUi.showError('#results-error', err);
    }
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    SanaiUi.clearError('#results-error');
    if (!citySel.value) {
      SanaiUi.showError('#results-error', new Error('اختر المدينة أولاً.'));
      return;
    }
    q.city = citySel.value;
    q.district = districtSel.value;
    q.profession = professionSel.value;
    q.page = 1;
    window.location.assign(pageUrl(1));
  });

  async function init() {
    try {
      await SanaiUi.bindCityDistrict(citySel, districtSel, {
        cityId: q.city, districtId: q.district,
        cityPlaceholder: 'اختر المدينة', districtPlaceholder: 'كل الأحياء'
      });
      SanaiUi.fillSelect(professionSel, await SanaiUi.lookups.professions(), { placeholder: 'كل المهن', selected: q.profession });
    } catch (err) {
      SanaiUi.showError('#results-error', err);
    }
    loadResults();
  }

  init();
})();
