// Sanai3y.Api/wwwroot/js/admin-workers.js
// Pending workers: GET admin/workers/pending, view the private ID photo + selfie (fetched with the token as images),
// approve (POST admin/workers/{id}/approve) or reject with a reason (POST admin/workers/{id}/reject { reason }).
// Errors: every action restores its button, unlocks the card, and refreshes the list when the server says the
// worker was already handled (400 / 404 / 409). Escape closes the reject panel.
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var list = document.getElementById('workers-list');
  var total = document.getElementById('pending-total');

  // Document type segment of GET admin/workers/{id}/documents/{type}. Change here if Swagger shows other values.
  var DOC_TYPES = [
    { type: 'id', label: 'صورة البطاقة' },
    { type: 'selfie', label: 'صورة السيلفي مع البطاقة' }
  ];

  var items = [];
  var urls = {}; // object URLs per worker, revoked when the card goes away

  function label(x) { return typeof x === 'string' ? x : (x && x.name) || ''; }
  function workerId(w) { return w.userId || w.workerId || w.id; }
  function num(n) { return new Intl.NumberFormat('ar-EG').format(n); }

  function renderCard(w) {
    var id = workerId(w);
    var professions = (w.professions || []).map(label).filter(Boolean).join('، ');
    var city = w.cityName || label(w.city);
    var meta = [];
    if (w.email) meta.push('<span dir="ltr">' + esc(w.email) + '</span>');
    if (w.phoneNumber || w.phone) meta.push('<span dir="ltr">' + esc(w.phoneNumber || w.phone) + '</span>');
    if (city) meta.push('<span>' + esc(city) + '</span>');
    if (professions) meta.push('<span>' + esc(professions) + '</span>');
    if (w.experienceYears !== undefined && w.experienceYears !== null) meta.push('<span>خبرة ' + esc(num(w.experienceYears)) + ' سنة</span>');

    return '<li class="s3-card s3-card--column" data-id="' + esc(id) + '">' +
      '<h2 class="s3-card__title">' + esc(w.fullName || 'صنايعي') + '</h2>' +
      (meta.length ? '<div class="s3-meta">' + meta.join('') + '</div>' : '') +
      (w.bio ? '<p>' + esc(w.bio) + '</p>' : '') +
      '<div class="s3-row">' +
        '<button type="button" class="s3-btn s3-btn--ghost s3-btn--small js-docs">عرض المستندات</button>' +
        '<button type="button" class="s3-btn s3-btn--small js-approve">قبول</button>' +
        '<button type="button" class="s3-btn s3-btn--danger s3-btn--small js-reject-open">رفض</button>' +
      '</div>' +
      '<div class="s3-docs js-docs-panel" hidden></div>' +
      '<div class="s3-notice s3-notice--bad s3-stack js-reject-panel" hidden>' +
        '<div class="s3-field"><label>سبب الرفض (يظهر للصنايعي)</label>' +
        '<textarea class="js-reason" maxlength="300" placeholder="مثال: صورة البطاقة غير واضحة"></textarea></div>' +
        '<div class="s3-alert js-reject-error" hidden></div>' +
        '<div class="s3-row">' +
          '<button type="button" class="s3-btn s3-btn--danger s3-btn--small js-reject-confirm">تأكيد الرفض</button>' +
          '<button type="button" class="s3-btn s3-btn--ghost s3-btn--small js-reject-back">تراجع</button>' +
        '</div></div>' +
      '</li>';
  }

  function render() {
    total.textContent = num(items.length) + ' بانتظار المراجعة';
    list.innerHTML = items.length
      ? items.map(renderCard).join('')
      : '<li class="s3-empty">لا يوجد صنايعية بانتظار التوثيق الآن.</li>';
  }

  function revokeAll() {
    Object.keys(urls).forEach(function (id) { urls[id].forEach(function (u) { URL.revokeObjectURL(u); }); });
    urls = {};
  }

  async function load() {
    revokeAll();
    SanaiUi.clearError('#workers-error');
    list.innerHTML = '<li class="s3-empty">جارٍ التحميل…</li>';
    try {
      var data = await SanaiApi.get('admin/workers/pending');
      items = Array.isArray(data) ? data : (data && data.items) || [];
      render();
    } catch (err) {
      items = [];
      total.textContent = '';
      list.innerHTML = '<li class="s3-empty">تعذر تحميل القائمة. <button type="button" class="s3-link js-retry">إعادة المحاولة</button></li>';
      SanaiUi.showError('#workers-error', err);
    }
  }

  // Removes one card without re-rendering the others (their open document panels stay as they are).
  function removeWorker(id) {
    (urls[id] || []).forEach(function (u) { URL.revokeObjectURL(u); });
    delete urls[id];
    items = items.filter(function (w) { return String(workerId(w)) !== String(id); });
    Array.prototype.slice.call(list.children).forEach(function (li) {
      if (li.getAttribute('data-id') === String(id)) li.remove();
    });
    if (items.length) total.textContent = num(items.length) + ' بانتظار المراجعة'; else render();
  }

  // ---------- documents ----------
  // Loads one private image as a blob (the request carries the Authorization header). Retryable per image.
  async function loadDoc(id, fig, type) {
    var slot = fig.querySelector('.js-doc-slot');
    var def = DOC_TYPES.filter(function (d) { return d.type === type; })[0];
    slot.innerHTML = '<span class="s3-hint">جارٍ التحميل…</span>';
    try {
      var blob = await SanaiApi.getBlob('admin/workers/' + encodeURIComponent(id) + '/documents/' + type);
      var url = URL.createObjectURL(blob);
      (urls[id] = urls[id] || []).push(url);
      slot.innerHTML = '<a href="' + esc(url) + '" target="_blank" rel="noopener" title="فتح بالحجم الكامل"><img src="' + esc(url) + '" alt="' + esc(def.label) + '" /></a>';
    } catch (err) {
      slot.innerHTML = '<span class="s3-hint">تعذر تحميل الصورة: ' + esc(SanaiUi.translate(err.message)) + '</span> ' +
        '<button type="button" class="s3-link js-doc-retry" data-type="' + esc(type) + '">إعادة المحاولة</button>';
    }
  }

  function toggleDocs(card, id) {
    var panel = card.querySelector('.js-docs-panel');
    if (!panel.hidden) { panel.hidden = true; return; }
    panel.hidden = false;
    if (panel.dataset.loaded) return;
    panel.dataset.loaded = '1';
    panel.innerHTML = DOC_TYPES.map(function (d) {
      return '<figure class="s3-doc" data-type="' + esc(d.type) + '"><figcaption>' + esc(d.label) + '</figcaption><div class="js-doc-slot"></div></figure>';
    }).join('');
    DOC_TYPES.forEach(function (d) { loadDoc(id, panel.querySelector('[data-type="' + d.type + '"]'), d.type); });
  }

  // ---------- approve / reject ----------
  function lock(card, locked) {
    Array.prototype.forEach.call(card.querySelectorAll('button'), function (b) { b.disabled = locked; });
  }

  async function act(card, btn, busyText, task, okMessage) {
    var id = card.getAttribute('data-id');
    lock(card, true);
    var result = await SanaiUi.withButton(btn, busyText, task); // restores the button label in every case
    if (result.ok) {
      SanaiUi.toast(okMessage);
      removeWorker(id);
      return;
    }
    if (card.isConnected) lock(card, false);
    SanaiUi.toast(result.error.message, 'error');
    if (SanaiUi.isStale(result.error)) load(); // another admin may have handled this worker already
  }

  list.addEventListener('click', function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    if (btn.classList.contains('js-retry')) { load(); return; }
    var card = btn.closest('li[data-id]');
    if (!card) return;
    var id = card.getAttribute('data-id');
    SanaiUi.disarmOthers(card, btn);

    if (btn.classList.contains('js-docs')) {
      toggleDocs(card, id);
    } else if (btn.classList.contains('js-doc-retry')) {
      loadDoc(id, btn.closest('.s3-doc'), btn.getAttribute('data-type'));
    } else if (btn.classList.contains('js-approve')) {
      if (!SanaiUi.armed(btn, 'تأكيد القبول؟')) return;
      act(card, btn, 'جارٍ القبول…', function () { return SanaiApi.post('admin/workers/' + encodeURIComponent(id) + '/approve'); }, 'تم قبول الصنايعي وسيصله إشعار.');
    } else if (btn.classList.contains('js-reject-open')) {
      var panel = card.querySelector('.js-reject-panel');
      panel.hidden = false;
      panel.querySelector('.js-reason').focus();
    } else if (btn.classList.contains('js-reject-back')) {
      card.querySelector('.js-reject-panel').hidden = true;
      card.querySelector('.js-reject-open').focus();
    } else if (btn.classList.contains('js-reject-confirm')) {
      var reason = card.querySelector('.js-reason').value.trim();
      var errBox = card.querySelector('.js-reject-error');
      if (!reason) { SanaiUi.showError(errBox, new Error('اكتب سبب الرفض ليعرف الصنايعي ما يصححه.')); return; }
      SanaiUi.clearError(errBox);
      act(card, btn, 'جارٍ الرفض…', function () { return SanaiApi.post('admin/workers/' + encodeURIComponent(id) + '/reject', { reason: reason }); }, 'تم رفض الصنايعي وسيصله السبب.');
    }
  });

  // Escape closes an open reject panel and returns focus to its button.
  list.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var panel = e.target.closest('.js-reject-panel');
    if (!panel) return;
    panel.hidden = true;
    panel.closest('li[data-id]').querySelector('.js-reject-open').focus();
  });

  window.addEventListener('pagehide', revokeAll);

  load();
})();
