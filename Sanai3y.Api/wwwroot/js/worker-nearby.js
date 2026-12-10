// Sanai3y.Api/wwwroot/js/worker-nearby.js
// Open requests that match the worker's professions and districts: GET requests/nearby
// (a plain list, not paged; only for workers that CanWork()).
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;

  // The request details page (/requests/{id}) exists since phase 4.
  var LINK_TO_DETAILS = true;

  var list = document.getElementById('nearby-list');
  var notice = document.getElementById('nearby-notice');
  var count = document.getElementById('nearby-count');

  function num(n) { return new Intl.NumberFormat('ar-EG').format(n); }
  function label(x) { return typeof x === 'string' ? x : (x && x.name) || ''; }
  function shorten(text, max) {
    text = String(text || '');
    return text.length > max ? text.slice(0, max).trim() + '…' : text;
  }

  function renderCard(r) {
    var profession = r.professionName || label(r.profession);
    var district = r.districtName || label(r.district);
    var title = [profession, district].filter(Boolean).join(' — ') || 'طلب جديد';

    var meta = [];
    if (r.createdAt) meta.push('<span>نُشر ' + esc(SanaiUi.formatDate(r.createdAt, true)) + '</span>');
    if (r.expiresAt) meta.push('<span>ينتهي ' + esc(SanaiUi.formatDate(r.expiresAt)) + '</span>');
    if (r.quotesCount !== undefined && r.quotesCount !== null) meta.push('<span>' + esc(num(r.quotesCount)) + ' عرض</span>');

    var inner =
      '<div class="s3-card__body">' +
        '<h2 class="s3-card__title">' + esc(title) + '</h2>' +
        (r.description ? '<div>' + esc(shorten(r.description, 160)) + '</div>' : '') +
        (meta.length ? '<div class="s3-meta">' + meta.join('') + '</div>' : '') +
      '</div>';

    return LINK_TO_DETAILS
      ? '<li><a class="s3-card" href="/requests/' + encodeURIComponent(r.id) + '">' + inner + '</a></li>'
      : '<li><div class="s3-card">' + inner + '</div></li>';
  }

  async function init() {
    try {
      // The worker must be approved to see requests; explain it instead of showing an error.
      var me = await SanaiApi.get('workers/me');
      var state = SanaiUi.enumName('verification', me.verificationStatus) || 'NotSubmitted';
      if (state !== 'Approved') {
        notice.innerHTML = state === 'Pending'
          ? 'حسابك قيد المراجعة. ستظهر لك الطلبات بعد موافقة المشرف.'
          : 'لن تظهر لك الطلبات قبل توثيق حسابك. <a href="/worker/verification">أكمل التوثيق</a>';
        notice.hidden = false;
        return;
      }

      list.innerHTML = '<li class="s3-empty">جارٍ التحميل…</li>';
      var data = await SanaiApi.get('requests/nearby');
      var items = Array.isArray(data) ? data : (data && data.items) || [];
      count.textContent = num(items.length) + ' طلب';
      list.innerHTML = items.length
        ? items.map(renderCard).join('')
        : '<li class="s3-empty">لا توجد طلبات مطابقة الآن. سيصلك إشعار عند نشر طلب جديد في مهنتك وأحيائك. تأكد أن ملفك الشخصي يضم مهنتك وأحياءك.</li>';
    } catch (err) {
      list.innerHTML = '';
      SanaiUi.showError('#nearby-error', err);
    }
  }

  init();
})();
