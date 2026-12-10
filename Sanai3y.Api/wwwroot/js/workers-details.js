// Sanai3y.Api/wwwroot/js/workers-details.js
// Public worker profile: GET workers/{id} and GET workers/{id}/reviews (paged, hidden reviews excluded).
// Phone numbers are never part of these responses.
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var PLACEHOLDER = '/img/worker-placeholder.svg';
  var id = document.getElementById('worker-root').getAttribute('data-worker-id');

  var profileEl = document.getElementById('worker-profile');
  var reviewsSection = document.getElementById('reviews-section');
  var reviewsEl = document.getElementById('reviews');
  var moreBtn = document.getElementById('reviews-more');
  var reviewPage = 0;

  function num(n) { return new Intl.NumberFormat('ar-EG').format(n); }
  function label(x) { return typeof x === 'string' ? x : (x && x.name) || ''; }
  function labels(arr) { return (arr || []).map(label).filter(Boolean); }
  function photo(url) {
    if (!url) return PLACEHOLDER;
    return /^(https?:)?\//.test(url) ? url : '/' + url;
  }
  function stars(n) {
    var s = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return '<span class="s3-stars" role="img" aria-label="' + s + ' من 5">' + '★'.repeat(s) + '☆'.repeat(5 - s) + '</span>';
  }

  function renderProfile(w) {
    document.title = w.fullName + ' — صنايعي';
    var city = w.cityName || label(w.city);
    var professions = labels(w.professions);
    var districts = labels(w.districts);
    var available = w.isAvailable !== false;
    var rating = Number(w.avgRating) > 0
      ? '★ ' + SanaiUi.formatRating(w.avgRating) + ' (' + num(w.ratingCount || 0) + ' تقييم)'
      : 'لا توجد تقييمات بعد';

    var html =
      '<header class="s3-profile__head">' +
        '<img class="s3-avatar" src="' + esc(photo(w.photoUrl)) + '" alt="" />' +
        '<div>' +
          '<h1>' + esc(w.fullName) + '</h1>' +
          '<div class="s3-rating">' + esc(rating) + '</div> ' +
          '<span class="s3-badge ' + (available ? 's3-badge--approved' : 's3-badge--pending') + '">' + (available ? 'متاح للعمل' : 'مشغول حالياً') + '</span>' +
        '</div>' +
      '</header>' +
      '<dl class="s3-facts">' +
        (w.experienceYears !== undefined && w.experienceYears !== null ? '<div><dt>سنوات الخبرة</dt><dd>' + esc(num(w.experienceYears)) + '</dd></div>' : '') +
        '<div><dt>أعمال مكتملة</dt><dd>' + esc(num(w.completedJobsCount || 0)) + '</dd></div>' +
        (city ? '<div><dt>المدينة</dt><dd>' + esc(city) + '</dd></div>' : '') +
      '</dl>';

    if (w.bio) html += '<section class="s3-section"><h2>نبذة</h2><p>' + esc(w.bio) + '</p></section>';
    if (professions.length) html += '<section class="s3-section"><h2>المهن</h2><ul class="s3-tags">' + professions.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></section>';
    if (districts.length) html += '<section class="s3-section"><h2>الأحياء التي يخدمها</h2><ul class="s3-tags">' + districts.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') + '</ul></section>';

    profileEl.innerHTML = html;
    profileEl.hidden = false;
  }

  function renderReview(r) {
    return '<div class="s3-review">' +
      '<div class="s3-review__top"><span>' + stars(r.stars) + ' ' + esc(r.customerName || r.customerFullName || 'عميل') + '</span>' +
      '<span>' + esc(SanaiUi.formatDate(r.createdAt)) + '</span></div>' +
      (r.comment ? '<p>' + esc(r.comment) + '</p>' : '') +
      '</div>';
  }

  async function loadReviews() {
    reviewPage += 1;
    moreBtn.disabled = true;
    try {
      var result = await SanaiApi.get('workers/' + encodeURIComponent(id) + '/reviews', { page: reviewPage });
      var items = (result && result.items) || [];
      if (reviewPage === 1) {
        reviewsSection.hidden = false;
        if (!items.length) reviewsEl.innerHTML = '<div class="s3-empty">لا توجد تقييمات لهذا الصنايعي بعد.</div>';
      }
      if (items.length) reviewsEl.insertAdjacentHTML('beforeend', items.map(renderReview).join(''));
      var loaded = reviewsEl.querySelectorAll('.s3-review').length;
      moreBtn.hidden = loaded >= ((result && result.totalCount) || 0);
    } catch (err) {
      reviewPage -= 1;
      SanaiUi.toast(err.message, 'error');
    } finally {
      moreBtn.disabled = false;
    }
  }

  moreBtn.addEventListener('click', loadReviews);

  async function init() {
    try {
      renderProfile(await SanaiApi.get('workers/' + encodeURIComponent(id)));
    } catch (err) {
      if (err.status === 404) err = new Error('هذا الصنايعي غير موجود أو غير متاح حالياً. عُد إلى البحث واختر صنايعياً آخر.');
      SanaiUi.showError('#worker-error', err);
      return;
    }
    loadReviews();
  }

  init();
})();
