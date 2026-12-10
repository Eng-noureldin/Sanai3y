// Sanai3y.Api/wwwroot/js/requests-details.js
// Request details. One view, role panels:
//   everyone  : request info, photos, status notices, phones (the server fills them only for the two people involved)
//   Customer  : quotes table (accept, open chat), cancel, complete, review form after completion
//   Worker    : "my quote" panel (send / edit / withdraw), open chat, cancel an Agreed request they won
// API: GET requests/{id}; POST requests/{id}/quotes; PUT quotes/{id}; POST quotes/{id}/withdraw; POST quotes/{id}/accept;
//      POST requests/{id}/cancel { reason }; POST requests/{id}/complete; POST requests/{id}/review { stars, comment };
//      POST requests/{id}/chat { workerId } -> conversation id.
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var PLACEHOLDER = '/img/worker-placeholder.svg';
  var root = document.getElementById('req-root');
  var id = root.getAttribute('data-request-id');
  var me = SanaiAuth.user() || {};
  var isCustomer = SanaiAuth.role() === 'Customer';
  var isWorker = SanaiAuth.role() === 'Worker';

  var mainEl = document.getElementById('req-main');
  var quotesEl = document.getElementById('req-quotes');
  var actionsEl = document.getElementById('req-actions');
  var reviewEl = document.getElementById('req-review');
  var current = null;

  // ---------- helpers ----------
  function num(n) { return new Intl.NumberFormat('ar-EG').format(n); }
  function label(x) { return typeof x === 'string' ? x : (x && x.name) || ''; }
  // First defined value among several possible field names (the DTO names are confirmed in Swagger).
  function pick(obj, names) {
    for (var i = 0; i < names.length; i++) {
      if (obj && obj[names[i]] !== undefined && obj[names[i]] !== null) return obj[names[i]];
    }
    return null;
  }
  function photoUrl(p) {
    var url = typeof p === 'string' ? p : (p && p.url) || '';
    if (!url) return PLACEHOLDER;
    return /^(https?:)?\//.test(url) ? url : '/' + url;
  }
  function phoneLink(phone) {
    var clean = String(phone).replace(/[^\d+]/g, '');
    return '<a href="tel:' + esc(clean) + '" dir="ltr">' + esc(phone) + '</a>';
  }
  function statusName() { return SanaiUi.enumName('request', current && current.status); }
  function myQuoteOf(d) {
    var mine = (d.quotes || []).filter(function (q) { return q.isMine === true; });
    return mine.length ? mine[0] : null;
  }
  function reviewedKey() { return 'sanai3y.reviewed.' + id; }
  function reviewedLocally() { try { return localStorage.getItem(reviewedKey()) === '1'; } catch (e) { return false; } }
  function stars(n) {
    var s = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return '<span class="s3-stars" role="img" aria-label="' + s + ' من 5">' + '★'.repeat(s) + '☆'.repeat(5 - s) + '</span>';
  }

  // Two-step button: the first click arms it ("confirm?"), the second runs the action.
  function isArmed(btn, confirmText) {
    if (btn.dataset.armed === '1') return true;
    btn.dataset.armed = '1';
    btn.dataset.label = btn.textContent;
    btn.textContent = confirmText;
    setTimeout(function () {
      if (btn.dataset.armed === '1' && btn.isConnected) { btn.dataset.armed = ''; btn.textContent = btn.dataset.label; }
    }, 6000);
    return false;
  }

  // True while the user is typing in a form on this page (a live refresh must not wipe it).
  function isTyping() {
    var a = document.activeElement;
    return !!(a && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }

  // ---------- rendering: shared ----------
  function renderMain(d) {
    var profession = d.professionName || label(d.profession);
    var district = d.districtName || label(d.district);
    var title = [profession, district].filter(Boolean).join(' — ') || 'طلب';
    var state = statusName();
    document.title = title + ' — صنايعي';

    var photos = pick(d, ['photos', 'photoUrls']) || [];
    var workerName = '';
    (d.quotes || []).forEach(function (q) {
      if (SanaiUi.enumName('quote', q.status) === 'Accepted') workerName = pick(q, ['workerName', 'workerFullName']) || '';
    });

    var html = '<header><h1>' + esc(title) + ' ' + SanaiUi.badge('request', d.status) + '</h1></header>';

    html += '<dl class="s3-facts">' +
      (d.createdAt ? '<div><dt>تاريخ النشر</dt><dd>' + esc(SanaiUi.formatDate(d.createdAt, true)) + '</dd></div>' : '') +
      (state === 'Open' && d.expiresAt ? '<div><dt>ينتهي في</dt><dd>' + esc(SanaiUi.formatDate(d.expiresAt, true)) + '</dd></div>' : '') +
      (state === 'Completed' && d.completedAt ? '<div><dt>تاريخ الإنجاز</dt><dd>' + esc(SanaiUi.formatDate(d.completedAt, true)) + '</dd></div>' : '') +
      '</dl>';

    html += '<section class="s3-section"><h2>وصف المشكلة</h2><p class="s3-desc">' + esc(d.description) + '</p></section>';

    if (photos.length) {
      html += '<section class="s3-section"><h2>الصور</h2><div class="s3-gallery">' +
        photos.map(function (p) {
          var src = esc(photoUrl(p));
          return '<a href="' + src + '" target="_blank" rel="noopener"><img src="' + src + '" alt="صورة من الطلب" loading="lazy" /></a>';
        }).join('') + '</div></section>';
    }

    // Phones arrive only for the two people on an Agreed/Completed request; null for everyone else.
    var workerPhone = pick(d, ['workerPhone', 'acceptedWorkerPhone']);
    if (workerPhone || d.customerPhone) {
      html += '<div class="s3-notice s3-notice--ok"><strong>بيانات التواصل</strong>' +
        (workerPhone ? '<p>رقم الصنايعي' + (workerName ? ' (' + esc(workerName) + ')' : '') + ': ' + phoneLink(workerPhone) + '</p>' : '') +
        (d.customerPhone ? '<p>رقم العميل: ' + phoneLink(d.customerPhone) + '</p>' : '') +
        '</div>';
    }

    if (state === 'Cancelled') {
      html += '<div class="s3-notice s3-notice--bad">تم إلغاء الطلب. ' +
        (d.cancelReason ? 'السبب: ' + esc(d.cancelReason) : 'لم يُذكر سبب.') + '</div>';
    } else if (state === 'Expired') {
      html += '<div class="s3-notice s3-notice--bad">انتهت مدة الطلب دون قبول أي عرض.</div>';
    } else if (state === 'Completed') {
      html += '<div class="s3-notice s3-notice--ok">تم إنجاز هذا الطلب.</div>';
    }

    mainEl.innerHTML = html;
    mainEl.hidden = false;
  }

  // ---------- rendering: customer ----------
  function quoteRank(q) {
    var s = SanaiUi.enumName('quote', q.status);
    return s === 'Accepted' ? 0 : s === 'Pending' ? 1 : 2;
  }

  function renderCustomerQuotes(d) {
    var state = statusName();
    var quotes = (d.quotes || []).slice().sort(function (a, b) {
      return quoteRank(a) - quoteRank(b) || Number(a.price) - Number(b.price);
    });

    var html = '<h2>العروض (' + esc(num(quotes.length)) + ')</h2>';
    if (!quotes.length) {
      html += '<div class="s3-empty">' + (state === 'Open'
        ? 'لم تصل عروض بعد. سيصلك إشعار عند وصول أول عرض.'
        : 'لا توجد عروض على هذا الطلب.') + '</div>';
      quotesEl.innerHTML = html;
      quotesEl.hidden = false;
      return;
    }

    html += '<div class="s3-table-wrap"><table class="s3-table"><thead><tr>' +
      '<th scope="col">الصنايعي</th><th scope="col">التقييم</th><th scope="col">السعر</th>' +
      '<th scope="col">المدة</th><th scope="col">ملاحظة</th><th scope="col">الحالة</th><th scope="col"></th>' +
      '</tr></thead><tbody>';

    quotes.forEach(function (q) {
      var name = pick(q, ['workerName', 'workerFullName']) || 'صنايعي';
      var workerId = pick(q, ['workerId']);
      var avg = pick(q, ['workerRating', 'workerAvgRating', 'avgRating']);
      var ratingCount = pick(q, ['workerRatingCount', 'ratingCount']);
      var completed = pick(q, ['workerCompletedJobs', 'workerCompletedJobsCount', 'completedJobsCount']);
      var rating = Number(avg) > 0
        ? '★ ' + SanaiUi.formatRating(avg) + (ratingCount !== null ? ' (' + num(ratingCount) + ')' : '')
        : 'بدون تقييم';
      var qState = SanaiUi.enumName('quote', q.status);
      var canAccept = state === 'Open' && qState === 'Pending';
      var canChat = workerId && (state === 'Open' || state === 'Agreed') && (qState === 'Pending' || qState === 'Accepted');

      html += '<tr' + (qState === 'Accepted' ? ' class="is-accepted"' : '') + '>' +
        '<td>' + (workerId ? '<a href="/workers/' + encodeURIComponent(workerId) + '">' + esc(name) + '</a>' : esc(name)) +
          (completed !== null ? '<div class="s3-hint">' + esc(num(completed)) + ' عمل مكتمل</div>' : '') + '</td>' +
        '<td>' + esc(rating) + '</td>' +
        '<td><strong>' + esc(SanaiUi.formatPrice(q.price)) + '</strong></td>' +
        '<td>' + esc(num(q.durationDays)) + ' يوم</td>' +
        '<td>' + (q.note ? esc(q.note) : '—') + '</td>' +
        '<td>' + SanaiUi.badge('quote', q.status) + '</td>' +
        '<td><div class="s3-row">' +
          (canAccept ? '<button type="button" class="s3-btn s3-btn--small js-accept" data-quote-id="' + esc(q.id) + '">قبول العرض</button>' : '') +
          (canChat ? '<button type="button" class="s3-btn s3-btn--ghost s3-btn--small js-chat" data-worker-id="' + esc(workerId) + '">مراسلة</button>' : '') +
        '</div></td></tr>';
    });

    html += '</tbody></table></div>';
    quotesEl.innerHTML = html;
    quotesEl.hidden = false;
  }

  // ---------- rendering: worker ----------
  function renderWorkerPanel(d) {
    var state = statusName();
    var mine = myQuoteOf(d);
    var qState = mine ? SanaiUi.enumName('quote', mine.status) : null;
    var html = '<h2>عرضي</h2>';

    if (mine) {
      html += '<div class="s3-notice">' + SanaiUi.badge('quote', mine.status) +
        ' <strong>' + esc(SanaiUi.formatPrice(mine.price)) + '</strong> خلال ' + esc(num(mine.durationDays)) + ' يوم' +
        (mine.note ? '<p>' + esc(mine.note) + '</p>' : '') + '</div>';
    }

    if (state === 'Open' && (!mine || qState === 'Pending')) {
      html += '<form id="quote-form" class="s3-form" novalidate>' +
        '<div id="quote-error" class="s3-alert" hidden></div>' +
        '<div class="s3-field"><label for="q-price">السعر (ج.م)</label>' +
          '<input id="q-price" name="price" type="number" min="0.01" step="0.01" required dir="ltr" value="' + (mine ? esc(mine.price) : '') + '" /></div>' +
        '<div class="s3-field"><label for="q-days">المدة المتوقعة (بالأيام)</label>' +
          '<input id="q-days" name="durationDays" type="number" min="1" step="1" required dir="ltr" value="' + (mine ? esc(mine.durationDays) : '') + '" /></div>' +
        '<div class="s3-field"><label for="q-note">ملاحظة للعميل (اختياري)</label>' +
          '<textarea id="q-note" name="note" maxlength="500">' + (mine ? esc(mine.note || '') : '') + '</textarea></div>' +
        '<div class="s3-row">' +
          '<button type="submit" id="quote-submit" class="s3-btn">' + (mine ? 'حفظ التعديل' : 'إرسال العرض') + '</button>' +
          (mine ? '<button type="button" class="s3-btn s3-btn--ghost js-withdraw" data-quote-id="' + esc(mine.id) + '">سحب العرض</button>' : '') +
        '</div></form>';
    } else if (state === 'Open') {
      html += '<div class="s3-empty">لا يمكن تعديل هذا العرض.</div>';
    } else if (qState === 'Accepted') {
      html += '<div class="s3-notice s3-notice--ok">تم اختيار عرضك. بيانات العميل ظاهرة أعلاه.</div>';
    } else if (state === 'Agreed') {
      html += '<div class="s3-empty">تم الاتفاق مع صنايعي آخر على هذا الطلب.</div>';
    } else if (!mine) {
      html += '<div class="s3-empty">هذا الطلب لم يعد مفتوحاً لاستقبال العروض.</div>';
    }

    if (state === 'Open' || (state === 'Agreed' && qState === 'Accepted')) {
      html += '<div class="s3-row"><button type="button" class="s3-btn s3-btn--ghost js-chat" data-worker-id="' + esc(me.userId) + '">مراسلة العميل</button></div>';
    }

    quotesEl.innerHTML = html;
    quotesEl.hidden = false;
  }

  // ---------- rendering: actions ----------
  function renderActions(d) {
    var state = statusName();
    var mine = myQuoteOf(d);
    var iWon = isWorker && mine && SanaiUi.enumName('quote', mine.status) === 'Accepted';

    var canComplete = isCustomer && state === 'Agreed';
    var canCancel = (isCustomer && (state === 'Open' || state === 'Agreed')) || (iWon && state === 'Agreed');
    if (!canComplete && !canCancel) { actionsEl.hidden = true; return; }

    var reasonRequired = state === 'Agreed';
    var html = '<div class="s3-row">' +
      (canComplete ? '<button type="button" class="s3-btn js-complete">تم إنجاز العمل</button>' : '') +
      (canCancel ? '<button type="button" class="s3-btn s3-btn--ghost js-cancel-open">إلغاء الطلب</button>' : '') +
      '</div>';
    if (canCancel) {
      html += '<div id="cancel-panel" class="s3-notice s3-notice--bad s3-stack" hidden>' +
        '<div class="s3-field"><label for="cancel-reason">سبب الإلغاء' + (reasonRequired ? '' : ' (اختياري)') + '</label>' +
        '<textarea id="cancel-reason" maxlength="300"></textarea></div>' +
        '<div id="cancel-error" class="s3-alert" hidden></div>' +
        '<div class="s3-row">' +
          '<button type="button" class="s3-btn s3-btn--danger js-cancel-confirm" data-required="' + (reasonRequired ? '1' : '') + '">تأكيد الإلغاء</button>' +
          '<button type="button" class="s3-btn s3-btn--ghost js-cancel-back">تراجع</button>' +
        '</div></div>';
    }
    actionsEl.innerHTML = html;
    actionsEl.hidden = false;
  }

  // ---------- rendering: review (customer, Completed) ----------
  function renderReview(d) {
    if (!isCustomer || statusName() !== 'Completed') { reviewEl.hidden = true; return; }

    var existing = pick(d, ['review', 'myReview']);
    var reviewed = (existing && typeof existing === 'object') || d.hasReview === true || d.isReviewed === true || d.reviewed === true || reviewedLocally();
    var html = '<h2>تقييم الصنايعي</h2>';

    if (existing && typeof existing === 'object') {
      html += '<div class="s3-review">' + stars(existing.stars) + (existing.comment ? '<p>' + esc(existing.comment) + '</p>' : '') + '</div>';
    } else if (reviewed) {
      html += '<div class="s3-notice s3-notice--ok">شكراً لتقييمك.</div>';
    } else {
      html += '<form id="review-form" class="s3-form" novalidate>' +
        '<div id="review-error" class="s3-alert" hidden></div>' +
        '<fieldset class="s3-field s3-field--choice"><legend>كم تقيّم العمل؟</legend><div class="s3-choice">' +
        [5, 4, 3, 2, 1].map(function (n) {
          return '<label><input type="radio" name="stars" value="' + n + '"' + (n === 5 ? ' checked' : '') + ' /> <span>' + n + ' ★</span></label>';
        }).join('') + '</div></fieldset>' +
        '<div class="s3-field"><label for="r-comment">تعليق (اختياري)</label>' +
        '<textarea id="r-comment" name="comment" maxlength="500"></textarea></div>' +
        '<button type="submit" id="review-submit" class="s3-btn">إرسال التقييم</button></form>';
    }
    reviewEl.innerHTML = html;
    reviewEl.hidden = false;
  }

  // ---------- data ----------
  async function load() {
    try {
      current = await SanaiApi.get('requests/' + encodeURIComponent(id));
      SanaiUi.clearError('#req-error');
      renderMain(current);
      if (isCustomer) renderCustomerQuotes(current);
      else if (isWorker) renderWorkerPanel(current);
      renderActions(current);
      renderReview(current);
    } catch (err) {
      mainEl.hidden = quotesEl.hidden = actionsEl.hidden = reviewEl.hidden = true;
      SanaiUi.showError('#req-error', err);
    }
  }

  async function run(btn, busyText, task, successMessage) {
    var original = btn.dataset.label || btn.textContent;
    SanaiUi.setBusy(btn, true, busyText);
    try {
      await task();
      SanaiUi.toast(successMessage);
      await load();
    } catch (err) {
      SanaiUi.setBusy(btn, false);
      btn.textContent = original;
      btn.dataset.armed = '';
      SanaiUi.toast(err.message, 'error');
      // A concurrent change (e.g. another accept) leaves the page stale: refresh it.
      if (err.status === 400 || err.status === 409) load();
    }
  }

  // Opens (or reuses) the conversation, then goes to the chat page.
  async function openChat(btn, workerId) {
    var original = btn.textContent;
    SanaiUi.setBusy(btn, true, 'جارٍ الفتح…');
    try {
      var res = await SanaiApi.post('requests/' + id + '/chat', { workerId: workerId });
      var convId = res && typeof res === 'object' ? pick(res, ['id', 'conversationId']) : res;
      if (convId === null || isNaN(Number(convId))) throw new Error('تعذر فتح المحادثة. حاول مرة أخرى.');
      window.location.assign('/chats/' + Number(convId) + '?request=' + encodeURIComponent(id)); // leaves the page
    } catch (err) {
      SanaiUi.setBusy(btn, false);
      btn.textContent = original;
      SanaiUi.toast(err.message, 'error');
    }
  }

  // ---------- actions (delegated) ----------
  root.addEventListener('click', function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;

    if (btn.classList.contains('js-accept')) {
      if (!isArmed(btn, 'تأكيد القبول؟')) return;
      run(btn, 'جارٍ القبول…', function () { return SanaiApi.post('quotes/' + btn.dataset.quoteId + '/accept'); }, 'تم قبول العرض. أصبح رقم الصنايعي ظاهراً لك.');
    } else if (btn.classList.contains('js-withdraw')) {
      if (!isArmed(btn, 'تأكيد سحب العرض؟')) return;
      run(btn, 'جارٍ السحب…', function () { return SanaiApi.post('quotes/' + btn.dataset.quoteId + '/withdraw'); }, 'تم سحب العرض.');
    } else if (btn.classList.contains('js-chat')) {
      openChat(btn, btn.dataset.workerId);
    } else if (btn.classList.contains('js-complete')) {
      if (!isArmed(btn, 'تأكيد: تم الإنجاز؟')) return;
      run(btn, 'جارٍ الحفظ…', function () { return SanaiApi.post('requests/' + id + '/complete'); }, 'تم تسجيل إنجاز العمل. يمكنك الآن تقييم الصنايعي.');
    } else if (btn.classList.contains('js-cancel-open')) {
      document.getElementById('cancel-panel').hidden = false;
      document.getElementById('cancel-reason').focus();
    } else if (btn.classList.contains('js-cancel-back')) {
      document.getElementById('cancel-panel').hidden = true;
      SanaiUi.clearError('#cancel-error');
    } else if (btn.classList.contains('js-cancel-confirm')) {
      var reason = document.getElementById('cancel-reason').value.trim();
      if (btn.dataset.required && !reason) {
        SanaiUi.showError('#cancel-error', new Error('اكتب سبب الإلغاء.'));
        return;
      }
      SanaiUi.clearError('#cancel-error');
      run(btn, 'جارٍ الإلغاء…', function () { return SanaiApi.post('requests/' + id + '/cancel', { reason: reason || null }); }, 'تم إلغاء الطلب.');
    }
  });

  root.addEventListener('submit', async function (e) {
    var form = e.target;

    if (form.id === 'quote-form') {
      e.preventDefault();
      SanaiUi.clearError('#quote-error');
      var price = Number(form.price.value);
      var days = Number(form.durationDays.value);
      var problem = null;
      if (!(price > 0)) problem = 'اكتب سعراً أكبر من صفر.';
      else if (!Number.isInteger(days) || days < 1) problem = 'اكتب مدة صحيحة بالأيام (يوم واحد على الأقل).';
      if (problem) { SanaiUi.showError('#quote-error', new Error(problem)); return; }

      var mine = myQuoteOf(current);
      var body = { price: price, durationDays: days, note: form.note.value.trim() };
      var btn = document.getElementById('quote-submit');
      SanaiUi.setBusy(btn, true, 'جارٍ الإرسال…');
      try {
        if (mine) await SanaiApi.put('quotes/' + mine.id, body);
        else await SanaiApi.post('requests/' + id + '/quotes', body);
        SanaiUi.toast(mine ? 'تم تعديل عرضك.' : 'تم إرسال عرضك للعميل.');
        await load();
      } catch (err) {
        SanaiUi.setBusy(btn, false);
        SanaiUi.showError('#quote-error', err);
      }
    } else if (form.id === 'review-form') {
      e.preventDefault();
      SanaiUi.clearError('#review-error');
      var picked = form.querySelector('input[name="stars"]:checked');
      if (!picked) { SanaiUi.showError('#review-error', new Error('اختر عدد النجوم.')); return; }

      var rbtn = document.getElementById('review-submit');
      SanaiUi.setBusy(rbtn, true, 'جارٍ الإرسال…');
      try {
        await SanaiApi.post('requests/' + id + '/review', { stars: Number(picked.value), comment: form.comment.value.trim() || null });
        try { localStorage.setItem(reviewedKey(), '1'); } catch (x) { /* storage blocked */ }
        SanaiUi.toast('شكراً لتقييمك.');
        await load();
      } catch (err) {
        SanaiUi.setBusy(rbtn, false);
        SanaiUi.showError('#review-error', err);
      }
    }
  });

  // Live updates: a new quote or a status change arrives as a notification, so refresh the page data.
  document.addEventListener('sanai3y:notification', function () {
    if (current && !isTyping()) load(); // never wipe something the user is typing
  });

  load();
})();
