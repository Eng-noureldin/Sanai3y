// Sanai3y.Api/wwwroot/js/admin-reviews.js
// Reviews: GET admin/reviews, hide one with POST admin/reviews/{id}/hide
// (the server recalculates the worker's average rating when a review is hidden).
// Errors: the button is always restored; when the server reports a changed state the list is refreshed.
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var list = document.getElementById('reviews-list');
  var filter = document.getElementById('rv-filter');
  var count = document.getElementById('reviews-count');
  var items = [];

  function num(n) { return new Intl.NumberFormat('ar-EG').format(n); }
  function stars(n) {
    var s = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return '<span class="s3-stars" role="img" aria-label="' + s + ' من 5">' + '★'.repeat(s) + '☆'.repeat(5 - s) + '</span>';
  }

  function renderCard(r) {
    var hidden = r.isHidden === true;
    var worker = r.workerName || r.workerFullName || '';
    var customer = r.customerName || r.customerFullName || '';
    return '<li class="s3-card s3-card--column" data-id="' + esc(r.id) + '">' +
      '<div class="s3-row">' + stars(r.stars) + (hidden ? SanaiUi.pill('مخفي', 'hidden') : '') + '</div>' +
      '<div class="s3-meta">' +
        (worker ? '<span>عن الصنايعي: ' + esc(worker) + '</span>' : '') +
        (customer ? '<span>من العميل: ' + esc(customer) + '</span>' : '') +
        '<span>' + esc(SanaiUi.formatDate(r.createdAt, true)) + '</span>' +
      '</div>' +
      (r.comment ? '<p>' + esc(r.comment) + '</p>' : '<p class="s3-hint">بدون تعليق.</p>') +
      (hidden ? '' : '<div class="s3-row"><button type="button" class="s3-btn s3-btn--danger s3-btn--small js-hide">إخفاء التقييم</button></div>') +
      '</li>';
  }

  function render() {
    var wanted = filter.value;
    var shown = items.filter(function (r) {
      return !wanted || (wanted === 'hidden') === (r.isHidden === true);
    });
    count.textContent = num(shown.length) + ' تقييم';
    list.innerHTML = shown.length
      ? shown.map(renderCard).join('')
      : '<li class="s3-empty">' + (items.length ? 'لا توجد تقييمات بهذا الفلتر.' : 'لا توجد تقييمات بعد.') + '</li>';
  }

  async function load() {
    SanaiUi.clearError('#reviews-error');
    list.innerHTML = '<li class="s3-empty">جارٍ التحميل…</li>';
    try {
      var data = await SanaiApi.get('admin/reviews');
      items = Array.isArray(data) ? data : (data && data.items) || [];
      render();
    } catch (err) {
      items = [];
      count.textContent = '';
      list.innerHTML = '<li class="s3-empty">تعذر تحميل التقييمات. <button type="button" class="s3-link js-retry">إعادة المحاولة</button></li>';
      SanaiUi.showError('#reviews-error', err);
    }
  }

  list.addEventListener('click', async function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    if (btn.classList.contains('js-retry')) { load(); return; }
    if (!btn.classList.contains('js-hide')) return;
    var card = btn.closest('li[data-id]');
    if (!card) return;

    SanaiUi.disarmOthers(list, btn);
    if (!SanaiUi.armed(btn, 'تأكيد الإخفاء؟')) return;

    var id = card.getAttribute('data-id');
    var result = await SanaiUi.withButton(btn, 'جارٍ الإخفاء…', function () {
      return SanaiApi.post('admin/reviews/' + encodeURIComponent(id) + '/hide');
    });
    if (result.ok) {
      items.forEach(function (r) { if (String(r.id) === id) r.isHidden = true; });
      SanaiUi.toast('تم إخفاء التقييم وإعادة حساب تقييم الصنايعي.');
      render();
    } else {
      SanaiUi.toast(result.error.message, 'error');
      if (SanaiUi.isStale(result.error)) load(); // e.g. already hidden by another admin
    }
  });

  filter.addEventListener('change', render);
  load();
})();
