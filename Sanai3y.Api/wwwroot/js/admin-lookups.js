// Sanai3y.Api/wwwroot/js/admin-lookups.js
// Admin lookups: cities, districts (per city) and professions: add, rename, activate / deactivate.
//
// The lookups write routes are not documented yet (Dev 6). They are all declared in KINDS below, in one place:
//   list    GET   admin/cities | admin/cities/{cityId}/districts | admin/professions   -> [{ id, name, isActive }]
//                 (falls back to the public active-only lists if the admin list answers 404/405)
//   add     POST  admin/cities { name } | admin/districts { cityId, name } | admin/professions { name }
//   rename  PUT   admin/{kind}/{id} { name }
//   active  POST  admin/{kind}/{id}/active { isActive }
//
// Behaviour: Enter saves a rename, Escape cancels it (and clears an "add" box); only one row is edited at a time;
// every button is restored after any error; a 404/409 (and a 400 on activate/deactivate) refreshes the list;
// a 400 on add/rename keeps what you typed so you can fix it.
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var root = document.getElementById('lk-root');
  var cityPicker = document.getElementById('lk-city');
  var districtForm = root.querySelector('form[data-kind="districts"]');
  var cityId = '';
  var districtSeq = 0;

  var KINDS = {
    cities: {
      list: function () { return 'admin/cities'; },
      publicList: function () { return 'cities'; },
      add: function () { return 'admin/cities'; },
      addBody: function (name) { return { name: name }; },
      rename: function (id) { return 'admin/cities/' + id; },
      active: function (id) { return 'admin/cities/' + id + '/active'; },
      noun: 'المدينة'
    },
    districts: {
      list: function (parent) { return 'admin/cities/' + parent + '/districts'; },
      publicList: function (parent) { return 'cities/' + parent + '/districts'; },
      add: function () { return 'admin/districts'; },
      addBody: function (name, parent) { return { cityId: Number(parent), name: name }; },
      rename: function (id) { return 'admin/districts/' + id; },
      active: function (id) { return 'admin/districts/' + id + '/active'; },
      noun: 'الحي'
    },
    professions: {
      list: function () { return 'admin/professions'; },
      publicList: function () { return 'professions'; },
      add: function () { return 'admin/professions'; },
      addBody: function (name) { return { name: name }; },
      rename: function (id) { return 'admin/professions/' + id; },
      active: function (id) { return 'admin/professions/' + id + '/active'; },
      noun: 'المهنة'
    }
  };

  function asArray(data) { return Array.isArray(data) ? data : (data && data.items) || []; }
  function listEl(kind) { return root.querySelector('[data-list="' + kind + '"]'); }
  function isActive(item) { return item.isActive !== false && item.active !== false; }
  function gone(err) { return err.status === 404 || err.status === 409; } // the item changed or disappeared

  async function fetchItems(kind, parent) {
    var k = KINDS[kind];
    try {
      return asArray(await SanaiApi.get(k.list(parent)));
    } catch (err) {
      if (err.status === 404 || err.status === 405) {
        document.getElementById('lk-notice').hidden = false; // only the active items can be shown
        return asArray(await SanaiApi.get(k.publicList(parent)));
      }
      throw err;
    }
  }

  // ---------- rendering ----------
  function renderRow(kind, item) {
    var active = isActive(item);
    return '<li class="s3-lk__row' + (active ? '' : ' is-inactive') + '" data-kind="' + kind + '" data-id="' + esc(item.id) + '" data-name="' + esc(item.name) + '" data-active="' + (active ? '1' : '') + '">' +
      '<span class="s3-lk__name">' + esc(item.name) + '</span>' +
      (active ? SanaiUi.pill('نشط', 'active') : SanaiUi.pill('معطّل', 'blocked')) +
      '<button type="button" class="s3-btn s3-btn--ghost s3-btn--small js-rename">تعديل الاسم</button>' +
      '<button type="button" class="s3-btn s3-btn--small ' + (active ? 's3-btn--danger' : 's3-btn--ghost') + ' js-toggle">' + (active ? 'تعطيل' : 'تفعيل') + '</button>' +
      '</li>';
  }

  // Puts a row back to normal from its own data attributes (no request). Returns the new row.
  function restoreRow(li) {
    var tmp = document.createElement('div');
    tmp.innerHTML = renderRow(li.getAttribute('data-kind'), {
      id: li.getAttribute('data-id'), name: li.getAttribute('data-name'), isActive: !!li.getAttribute('data-active')
    });
    var fresh = tmp.firstChild;
    li.replaceWith(fresh);
    return fresh;
  }

  function emptyText(kind) {
    return kind === 'districts' && !cityId ? 'اختر مدينة لعرض أحيائها.' : 'لا توجد عناصر بعد. أضف أول عنصر من النموذج أعلاه.';
  }

  async function refresh(kind) {
    var ul = listEl(kind);
    var parent = kind === 'districts' ? cityId : null;
    if (kind === 'districts' && !cityId) { ul.innerHTML = '<li class="s3-empty">' + emptyText(kind) + '</li>'; return []; }

    var seq = kind === 'districts' ? ++districtSeq : 0; // ignore a slow answer for a city that is no longer selected
    try {
      var items = await fetchItems(kind, parent);
      if (kind === 'districts' && seq !== districtSeq) return [];
      SanaiUi.clearError('#lk-error');
      ul.innerHTML = items.length ? items.map(function (i) { return renderRow(kind, i); }).join('') : '<li class="s3-empty">' + emptyText(kind) + '</li>';
      return items;
    } catch (err) {
      if (kind === 'districts' && seq !== districtSeq) return [];
      ul.innerHTML = '<li class="s3-empty">تعذر تحميل القائمة. <button type="button" class="s3-link js-retry" data-kind="' + kind + '">إعادة المحاولة</button></li>';
      SanaiUi.showError('#lk-error', err);
      return [];
    }
  }

  async function loadCityPicker() {
    var items = await refresh('cities');
    var previous = cityId;
    SanaiUi.fillSelect(cityPicker, items, { placeholder: 'اختر المدينة', selected: previous });
    if (!items.some(function (c) { return String(c.id) === String(previous); })) cityId = '';
    districtForm.hidden = !cityId;
    return items;
  }

  function reload(kind) { return kind === 'cities' ? loadCityPicker().then(function () { return refresh('districts'); }) : refresh(kind); }

  // ---------- add ----------
  root.addEventListener('submit', async function (e) {
    var form = e.target.closest('form.lk-add');
    if (!form) return;
    e.preventDefault();
    var kind = form.getAttribute('data-kind');
    var input = form.querySelector('input');
    var name = input.value.trim();
    if (!name) { SanaiUi.toast('اكتب الاسم أولاً.', 'error'); input.focus(); return; }

    var k = KINDS[kind];
    var result = await SanaiUi.withButton(form.querySelector('button'), 'جارٍ الإضافة…', function () {
      return SanaiApi.post(k.add(), k.addBody(name, cityId));
    });
    if (result.ok) {
      input.value = '';
      SanaiUi.toast('تمت إضافة ' + k.noun + '.');
      await reload(kind);
    } else {
      SanaiUi.toast(result.error.message, 'error'); // the typed name stays in the box
      if (gone(result.error)) reload(kind);
    }
    input.focus();
  });

  // ---------- rename / toggle ----------
  async function saveRename(row) {
    var kind = row.getAttribute('data-kind');
    var k = KINDS[kind];
    var id = row.getAttribute('data-id');
    var input = row.querySelector('.js-name-input');
    var btn = row.querySelector('.js-save');
    var name = input.value.trim();
    if (!name) { SanaiUi.toast('اكتب الاسم أولاً.', 'error'); input.focus(); return; }
    if (name === row.getAttribute('data-name')) { restoreRow(row); return; } // nothing changed

    input.disabled = true;
    var result = await SanaiUi.withButton(btn, 'جارٍ الحفظ…', function () { return SanaiApi.put(k.rename(id), { name: name }); });
    if (result.ok) {
      SanaiUi.toast('تم تعديل الاسم.');
      await reload(kind);
    } else {
      SanaiUi.toast(result.error.message, 'error');
      if (gone(result.error)) { reload(kind); return; }
      if (input.isConnected) { input.disabled = false; input.focus(); } // keep editing so the name can be fixed
    }
  }

  root.addEventListener('click', async function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    if (btn.classList.contains('js-retry')) {
      var retryKind = btn.getAttribute('data-kind');
      if (retryKind === 'cities') loadCityPicker(); else refresh(retryKind);
      return;
    }
    var row = btn.closest('li.s3-lk__row');
    if (!row) return;
    var kind = row.getAttribute('data-kind');
    var k = KINDS[kind];
    var id = row.getAttribute('data-id');
    SanaiUi.disarmOthers(root, btn);

    if (btn.classList.contains('js-rename')) {
      // only one row is edited at a time
      Array.prototype.forEach.call(root.querySelectorAll('.js-name-input'), function (inp) {
        var other = inp.closest('li.s3-lk__row');
        if (other !== row) restoreRow(other);
      });
      row.innerHTML = '<input type="text" maxlength="100" class="js-name-input" aria-label="الاسم الجديد" value="' + esc(row.getAttribute('data-name')) + '" />' +
        '<button type="button" class="s3-btn s3-btn--small js-save">حفظ</button>' +
        '<button type="button" class="s3-btn s3-btn--ghost s3-btn--small js-cancel">إلغاء</button>';
      var field = row.querySelector('input');
      field.focus();
      field.select();
    } else if (btn.classList.contains('js-cancel')) {
      restoreRow(row).querySelector('.js-rename').focus();
    } else if (btn.classList.contains('js-save')) {
      saveRename(row);
    } else if (btn.classList.contains('js-toggle')) {
      var willActivate = !row.getAttribute('data-active');
      if (!willActivate && !SanaiUi.armed(btn, 'تأكيد التعطيل؟')) return; // deactivating asks for confirmation
      var result = await SanaiUi.withButton(btn, 'جارٍ التنفيذ…', function () { return SanaiApi.post(k.active(id), { isActive: willActivate }); });
      if (result.ok) {
        SanaiUi.toast(willActivate ? 'تم التفعيل.' : 'تم التعطيل.');
        await reload(kind);
      } else {
        SanaiUi.toast(result.error.message, 'error');
        if (SanaiUi.isStale(result.error)) reload(kind); // the state changed under us (e.g. another admin)
      }
    }
  });

  // Enter saves the rename, Escape cancels it; Escape also clears an "add" box.
  root.addEventListener('keydown', function (e) {
    var input = e.target;
    if (input.classList && input.classList.contains('js-name-input')) {
      var row = input.closest('li.s3-lk__row');
      if (e.key === 'Enter') { e.preventDefault(); saveRename(row); }
      else if (e.key === 'Escape') { e.preventDefault(); restoreRow(row).querySelector('.js-rename').focus(); }
    } else if (e.key === 'Escape' && input.closest && input.closest('form.lk-add')) {
      input.value = '';
    }
  });

  cityPicker.addEventListener('change', function () {
    cityId = cityPicker.value;
    districtForm.hidden = !cityId;
    refresh('districts');
  });

  (async function init() {
    ['cities', 'districts', 'professions'].forEach(function (kind) {
      listEl(kind).innerHTML = '<li class="s3-empty">جارٍ التحميل…</li>';
    });
    try {
      await loadCityPicker();
      await refresh('professions');
      await refresh('districts');
    } catch (err) {
      SanaiUi.showError('#lk-error', err);
    }
  })();
})();
