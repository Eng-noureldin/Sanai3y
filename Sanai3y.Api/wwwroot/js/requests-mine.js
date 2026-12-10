// Sanai3y.Api/wwwroot/js/requests-mine.js
// The customer's requests: GET requests/mine (a plain list, newest first as the API returns it).
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var list = document.getElementById('mine-list');
  var filter = document.getElementById('m-filter');
  var count = document.getElementById('m-count');
  var items = [];

  function num(n) { return new Intl.NumberFormat('ar-EG').format(n); }
  function label(x) { return typeof x === 'string' ? x : (x && x.name) || ''; }
  function shorten(text, max) {
    text = String(text || '');
    return text.length > max ? text.slice(0, max).trim() + '…' : text;
  }

  function renderCard(r) {
    var profession = r.professionName || label(r.profession);
    var district = r.districtName || label(r.district);
    var title = [profession, district].filter(Boolean).join(' — ') || 'طلب';
    var meta = [];
    if (r.createdAt) meta.push('<span>نُشر ' + esc(SanaiUi.formatDate(r.createdAt, true)) + '</span>');
    if (r.quotesCount !== undefined && r.quotesCount !== null) meta.push('<span>' + esc(num(r.quotesCount)) + ' عرض</span>');

    return '<li><a class="s3-card" href="/requests/' + encodeURIComponent(r.id) + '">' +
      '<div class="s3-card__body">' +
        '<h2 class="s3-card__title">' + esc(title) + ' ' + SanaiUi.badge('request', r.status) + '</h2>' +
        (r.description ? '<div>' + esc(shorten(r.description, 140)) + '</div>' : '') +
        (meta.length ? '<div class="s3-meta">' + meta.join('') + '</div>' : '') +
      '</div></a></li>';
  }

  function render() {
    var wanted = filter.value;
    var shown = items.filter(function (r) { return !wanted || SanaiUi.enumName('request', r.status) === wanted; });
    count.textContent = num(shown.length) + ' طلب';
    if (shown.length) { list.innerHTML = shown.map(renderCard).join(''); return; }
    list.innerHTML = items.length
      ? '<li class="s3-empty">لا توجد طلبات بهذه الحالة.</li>'
      : '<li class="s3-empty">لم تنشر أي طلب بعد. <a href="/requests/create">انشر طلبك الأول</a> ليصلك عروض الصنايعية.</li>';
  }

  async function init() {
    list.innerHTML = '<li class="s3-empty">جارٍ التحميل…</li>';
    try {
      var data = await SanaiApi.get('requests/mine');
      items = Array.isArray(data) ? data : (data && data.items) || [];
      render();
    } catch (err) {
      list.innerHTML = '';
      SanaiUi.showError('#mine-error', err);
    }
  }

  filter.addEventListener('change', render);
  init();
})();
