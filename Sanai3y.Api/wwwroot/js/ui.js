// Sanai3y.Api/wwwroot/js/ui.js
// Shared helpers: enum maps (numbers OR strings), Arabic labels, formatting, messages, lookup dropdowns.
(function () {
  'use strict';

  // ---------- Enum maps ----------
  // The API sends Role / quote status / verification as numbers and request status as a string.
  // Every map accepts either form and returns the canonical English name.
  var ENUMS = {
    role: {
      names: { 1: 'Customer', 2: 'Worker', 3: 'Admin' },
      labels: { Customer: 'عميل', Worker: 'صنايعي', Admin: 'مدير' }
    },
    request: {
      names: { 1: 'Open', 2: 'Agreed', 3: 'Completed', 4: 'Cancelled', 5: 'Expired' },
      labels: { Open: 'مفتوح', Agreed: 'تم الاتفاق', Completed: 'مكتمل', Cancelled: 'ملغي', Expired: 'منتهي' }
    },
    quote: {
      names: { 1: 'Pending', 2: 'Accepted', 3: 'Rejected', 4: 'Withdrawn' },
      labels: { Pending: 'قيد الانتظار', Accepted: 'مقبول', Rejected: 'مرفوض', Withdrawn: 'مسحوب' }
    },
    verification: {
      names: { 0: 'NotSubmitted', 1: 'Pending', 2: 'Approved', 3: 'Rejected' },
      labels: { NotSubmitted: 'لم يُرسل بعد', Pending: 'قيد المراجعة', Approved: 'موثّق', Rejected: 'مرفوض' }
    }
  };

  // Adds or replaces an enum map, e.g. SanaiUi.registerEnum('userStatus', { 1: 'Active', 2: 'Blocked' }, { Active: 'نشط', Blocked: 'محظور' }).
  function registerEnum(kind, names, labels) {
    ENUMS[kind] = { names: names, labels: labels };
  }

  function enumName(kind, value) {
    var map = ENUMS[kind];
    if (!map || value === null || value === undefined || value === '') return null;
    if (typeof value === 'number' || /^\d+$/.test(String(value))) return map.names[Number(value)] || null;
    var wanted = String(value).toLowerCase();
    var found = null;
    Object.keys(map.labels).forEach(function (name) { if (name.toLowerCase() === wanted) found = name; });
    return found;
  }
  function enumLabel(kind, value) {
    var name = enumName(kind, value);
    return name ? ENUMS[kind].labels[name] : '—';
  }

  // ---------- Formatting ----------
  function escapeHtml(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Dates are stored in UTC; a value without "Z" or an offset is treated as UTC.
  function parseDate(value) {
    if (!value) return null;
    var text = String(value);
    if (/^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(text)) text += 'Z';
    var d = new Date(text);
    return isNaN(d.getTime()) ? null : d;
  }
  function formatDate(value, withTime) {
    var d = parseDate(value);
    if (!d) return '—';
    var options = { dateStyle: 'medium', timeZone: 'Africa/Cairo' };
    if (withTime) options.timeStyle = 'short';
    return new Intl.DateTimeFormat('ar-EG', options).format(d);
  }
  function formatPrice(value) {
    if (value === null || value === undefined || value === '') return '—';
    return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(Number(value)) + ' ج.م';
  }
  function formatRating(value) {
    var n = Number(value);
    if (!isFinite(n) || n <= 0) return 'لا توجد تقييمات';
    return new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);
  }

  // Badge HTML for a status: <span class="s3-badge s3-badge--open">مفتوح</span>
  function badge(kind, value) {
    var name = enumName(kind, value);
    return '<span class="s3-badge' + (name ? ' s3-badge--' + name.toLowerCase() : '') + '">' +
      escapeHtml(enumLabel(kind, value)) + '</span>';
  }

  // ---------- Query string ----------
  function queryParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  // ---------- Server messages -> Arabic ----------
  // BusinessException messages arrive in English. Teach the UI a message in one of three ways:
  //   1. MESSAGES   exact text: case-insensitive, extra spaces and a trailing period ignored,
  //                 and it also matches when the server text STARTS with the key.
  //   2. PATTERNS   [RegExp, 'replacement with $1'] for messages that carry a name or a number.
  //   3. SanaiUi.addMessages({ ... }) / SanaiUi.addPatterns([ ... ]) at runtime (handy from the console while testing).
  // Anything unknown is shown as the server wrote it and recorded: run SanaiUi.untranslated() in the
  // browser console after a test round to list exactly what is still missing.
  var MESSAGES = {
    'invalid email or password': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    'quote not found': 'العرض غير موجود.',
    'this is not your request': 'هذا الطلب ليس طلبك.',
    'this request is no longer open': 'هذا الطلب لم يعد مفتوحاً.',
    'this quote can no longer be accepted': 'لم يعد ممكناً قبول هذا العرض.',
    'this request was already updated': 'تم تحديث هذا الطلب من قبل. حدّث الصفحة وحاول مرة أخرى.',
    'your quote was accepted': 'تم قبول عرضك.',
    'the customer chose another quote': 'اختار العميل عرضاً آخر.'
    // Admin messages: add the real texts here once the admin module is merged, for example
    // 'worker is already approved': 'تم قبول هذا الصنايعي من قبل.',
  };
  var PATTERNS = [
    // [/^city (.+) already exists$/i, 'المدينة $1 موجودة بالفعل.']
  ];
  var unknownMessages = [];

  function normalizeMessage(text) {
    return String(text || '').trim().replace(/\s+/g, ' ').replace(/\.+$/, '').toLowerCase();
  }
  function translate(text) {
    var n = normalizeMessage(text);
    if (!n) return text;
    var keys = Object.keys(MESSAGES);
    for (var i = 0; i < keys.length; i++) {
      if (n === keys[i] || n.indexOf(keys[i]) === 0) return MESSAGES[keys[i]];
    }
    var raw = String(text).trim().replace(/\.+$/, ''); // patterns are tested without the trailing period
    for (var j = 0; j < PATTERNS.length; j++) {
      if (PATTERNS[j][0].test(raw)) return raw.replace(PATTERNS[j][0], PATTERNS[j][1]);
    }
    if (/[A-Za-z]{3}/.test(raw) && unknownMessages.indexOf(raw) === -1) {
      unknownMessages.push(raw);
      if (window.console && console.debug) console.debug('[i18n] untranslated server message:', raw);
    }
    return text;
  }
  function addMessages(map) {
    Object.keys(map || {}).forEach(function (key) { MESSAGES[normalizeMessage(key)] = map[key]; });
  }
  function addPatterns(list) {
    (list || []).forEach(function (pair) { PATTERNS.push(pair); });
  }

  // ---------- Messages ----------
  function resolve(target) {
    return typeof target === 'string' ? document.querySelector(target) : target;
  }
  // Puts the error text in an element (e.g. <div id="form-error" class="s3-alert" hidden>).
  // Several validation messages (ProblemDetails) are shown as a list.
  function showError(target, err) {
    var el = resolve(target);
    if (!el) return;
    var list = err && err.errors && err.errors.length > 1 ? err.errors : null;
    if (list) {
      el.innerHTML = '<ul>' + list.map(function (m) { return '<li>' + escapeHtml(translate(m)) + '</li>'; }).join('') + '</ul>';
    } else {
      el.textContent = translate(err && err.message ? err.message : String(err || 'حدث خطأ غير متوقع.'));
    }
    el.setAttribute('role', 'alert');
    el.hidden = false;
  }
  function clearError(target) {
    var el = resolve(target);
    if (!el) return;
    el.textContent = '';
    el.hidden = true;
  }
  function toast(message, type) {
    var host = document.getElementById('s3-toasts');
    if (!host) {
      host = document.createElement('div');
      host.id = 's3-toasts';
      host.className = 's3-toasts';
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    var item = document.createElement('div');
    item.className = 's3-toast' + (type ? ' s3-toast--' + type : '');
    item.textContent = translate(message);
    host.appendChild(item);
    setTimeout(function () { item.remove(); }, 4500);
  }
  // Disables a button while a request runs (prevents double submit).
  function setBusy(button, busy, busyText) {
    var el = resolve(button);
    if (!el) return;
    if (busy) {
      el.dataset.label = el.textContent;
      if (busyText) el.textContent = busyText;
      el.disabled = true;
    } else {
      if (el.dataset.label) el.textContent = el.dataset.label;
      el.disabled = false;
    }
  }

  // Two-step button: the first click arms it (shows confirmText), the second click returns true.
  //   if (!SanaiUi.armed(btn, 'تأكيد؟')) return;
  //   var r = await SanaiUi.withButton(btn, 'جارٍ التنفيذ…', function () { return SanaiApi.post(...); });
  // The original label stays in data-armed-label until disarm() or withButton() restores it.
  function armed(button, confirmText) {
    var el = resolve(button);
    if (el.dataset.armed === '1') { el.dataset.armed = ''; return true; }
    el.dataset.armed = '1';
    el.dataset.armedLabel = el.textContent;
    el.textContent = confirmText;
    setTimeout(function () { if (el.dataset.armed === '1') disarm(el); }, 6000);
    return false;
  }
  // Puts an armed (or half-armed) button back to its original label.
  function disarm(button) {
    var el = resolve(button);
    if (!el) return;
    if (el.dataset.armedLabel) el.textContent = el.dataset.armedLabel;
    el.dataset.armed = '';
    el.dataset.armedLabel = '';
  }
  // Disarms every armed button inside container except the one just clicked (call at the top of a click handler).
  function disarmOthers(container, except) {
    var box = resolve(container);
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-armed="1"]'), function (b) { if (b !== except) disarm(b); });
  }
  // Runs task() with the button disabled and showing busyText. Always restores the button (label, disabled,
  // armed state) when it is still on the page. Never throws: returns { ok: true, value } or { ok: false, error }.
  async function withButton(button, busyText, task) {
    var el = resolve(button);
    var original = el.dataset.armedLabel || el.textContent;
    el.disabled = true;
    if (busyText) el.textContent = busyText;
    try {
      return { ok: true, value: await task() };
    } catch (error) {
      return { ok: false, error: error };
    } finally {
      el.dataset.armed = '';
      el.dataset.armedLabel = '';
      if (el.isConnected) { el.disabled = false; el.textContent = original; }
    }
  }
  // The server says the thing changed under us (business rule 400, gone 404, conflict 409): refresh the data.
  function isStale(err) {
    return !!err && (err.status === 400 || err.status === 404 || err.status === 409);
  }
  // Small status pill: <span class="s3-badge s3-badge--approved">نشط</span> (kind = a badge modifier).
  function pill(text, kind) {
    return '<span class="s3-badge' + (kind ? ' s3-badge--' + kind : '') + '">' + escapeHtml(text) + '</span>';
  }

  // ---------- Lookups (cities, districts, professions) ----------
  // LookupItemDto is read as { id, name }. Results are cached per page load.
  var cache = {};
  function cached(key, loader) {
    if (!cache[key]) {
      cache[key] = loader().catch(function (e) { delete cache[key]; throw e; });
    }
    return cache[key];
  }
  var lookups = {
    cities: function () { return cached('cities', function () { return window.SanaiApi.get('cities'); }); },
    districts: function (cityId) {
      return cached('districts:' + cityId, function () { return window.SanaiApi.get('cities/' + cityId + '/districts'); });
    },
    professions: function () { return cached('professions', function () { return window.SanaiApi.get('professions'); }); }
  };

  // Fills a <select>. options: { placeholder: 'اختر المدينة', selected: 3 }
  function fillSelect(select, items, options) {
    var el = resolve(select);
    if (!el) return;
    options = options || {};
    var html = options.placeholder ? '<option value="">' + escapeHtml(options.placeholder) + '</option>' : '';
    (items || []).forEach(function (item) {
      html += '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.name) + '</option>';
    });
    el.innerHTML = html;
    if (options.selected !== undefined && options.selected !== null) el.value = String(options.selected);
  }

  // City -> district chain. Loads cities, then districts whenever the city changes.
  // options: { cityPlaceholder, districtPlaceholder, cityId, districtId }
  async function bindCityDistrict(citySelect, districtSelect, options) {
    var cityEl = resolve(citySelect);
    var districtEl = resolve(districtSelect);
    options = options || {};
    var districtPlaceholder = options.districtPlaceholder || 'كل الأحياء';

    async function loadDistricts(cityId, selected) {
      if (!cityId) {
        fillSelect(districtEl, [], { placeholder: districtPlaceholder });
        districtEl.disabled = true;
        return;
      }
      districtEl.disabled = true;
      fillSelect(districtEl, await lookups.districts(cityId), { placeholder: districtPlaceholder, selected: selected });
      districtEl.disabled = false;
    }

    fillSelect(cityEl, await lookups.cities(), { placeholder: options.cityPlaceholder || 'اختر المدينة', selected: options.cityId });
    await loadDistricts(cityEl.value, options.districtId);
    cityEl.addEventListener('change', function () {
      loadDistricts(cityEl.value).catch(function (e) { toast(e.message, 'error'); });
    });
  }

  window.SanaiUi = {
    enumName: enumName,
    enumLabel: enumLabel,
    roleName: function (v) { return enumName('role', v); },
    roleLabel: function (v) { return enumLabel('role', v); },
    badge: badge,
    escapeHtml: escapeHtml,
    translate: translate,
    parseDate: parseDate,
    formatDate: formatDate,
    formatPrice: formatPrice,
    formatRating: formatRating,
    queryParam: queryParam,
    showError: showError,
    clearError: clearError,
    toast: toast,
    setBusy: setBusy,
    armed: armed,
    disarm: disarm,
    disarmOthers: disarmOthers,
    withButton: withButton,
    isStale: isStale,
    addMessages: addMessages,
    addPatterns: addPatterns,
    untranslated: function () { return unknownMessages.slice(); },
    registerEnum: registerEnum,
    pill: pill,
    lookups: lookups,
    fillSelect: fillSelect,
    bindCityDistrict: bindCityDistrict
  };
})();
