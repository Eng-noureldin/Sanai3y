// Sanai3y.Api/wwwroot/js/admin-users.js
// Users: GET admin/users?search=, block / unblock (POST admin/users/{id}/block | unblock).
// Admins can see every user's phone here (phone-reveal rule). Admin accounts cannot be blocked from this page.
// Errors: the button is always restored; when the server reports a changed state the table is refreshed.
// Keyboard: Escape in the search box clears it.
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var me = String((SanaiAuth.user() || {}).userId || '');
  var box = document.getElementById('users-box');
  var count = document.getElementById('users-count');
  var input = document.getElementById('u-search');
  var form = document.getElementById('users-search');
  var timer = null;
  var requestSeq = 0;
  var firstLoad = true;

  function num(n) { return new Intl.NumberFormat('ar-EG').format(n); }

  function renderRow(u) {
    var role = SanaiUi.roleName(u.role);
    var blocked = u.isBlocked === true;
    var canAct = role !== 'Admin' && String(u.id) !== me;
    return '<tr data-id="' + esc(u.id) + '">' +
      '<td>' + esc(u.fullName || '—') + '</td>' +
      '<td dir="ltr">' + esc(u.email || '—') + '</td>' +
      '<td dir="ltr">' + esc(u.phoneNumber || u.phone || '—') + '</td>' +
      '<td>' + esc(SanaiUi.roleLabel(u.role)) + '</td>' +
      '<td>' + (blocked ? SanaiUi.pill('محظور', 'blocked') : SanaiUi.pill('نشط', 'active')) + '</td>' +
      '<td>' + esc(SanaiUi.formatDate(u.createdAt)) + '</td>' +
      '<td>' + (canAct
        ? '<button type="button" class="s3-btn s3-btn--small ' + (blocked ? 's3-btn--ghost js-unblock' : 's3-btn--danger js-block') + '">' + (blocked ? 'رفع الحظر' : 'حظر') + '</button>'
        : '') + '</td></tr>';
  }

  function render(items) {
    count.textContent = num(items.length) + ' مستخدم';
    if (!items.length) {
      box.innerHTML = '<div class="s3-empty">لا يوجد مستخدمون مطابقون. جرّب كلمة بحث أقصر أو امسح البحث.</div>';
      return;
    }
    box.innerHTML = '<div class="s3-table-wrap"><table class="s3-table"><thead><tr>' +
      '<th scope="col">الاسم</th><th scope="col">البريد</th><th scope="col">الموبايل</th><th scope="col">الدور</th>' +
      '<th scope="col">الحالة</th><th scope="col">تاريخ التسجيل</th><th scope="col"></th>' +
      '</tr></thead><tbody>' + items.map(renderRow).join('') + '</tbody></table></div>';
  }

  async function load() {
    var seq = ++requestSeq;
    if (firstLoad) box.innerHTML = '<div class="s3-empty">جارٍ التحميل…</div>';
    try {
      var data = await SanaiApi.get('admin/users', { search: input.value.trim() });
      if (seq !== requestSeq) return; // a newer search is already running
      firstLoad = false;
      SanaiUi.clearError('#users-error');
      render(Array.isArray(data) ? data : (data && data.items) || []);
    } catch (err) {
      if (seq !== requestSeq) return;
      count.textContent = '';
      box.innerHTML = '<div class="s3-empty">تعذر تحميل المستخدمين. <button type="button" class="s3-link js-retry">إعادة المحاولة</button></div>';
      SanaiUi.showError('#users-error', err);
    }
  }

  input.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(load, 350);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && input.value) { input.value = ''; clearTimeout(timer); load(); }
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); clearTimeout(timer); load(); });

  box.addEventListener('click', async function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    if (btn.classList.contains('js-retry')) { load(); return; }
    var row = btn.closest('tr[data-id]');
    if (!row) return;
    var blocking = btn.classList.contains('js-block');
    if (!blocking && !btn.classList.contains('js-unblock')) return;

    SanaiUi.disarmOthers(box, btn);
    if (!SanaiUi.armed(btn, blocking ? 'تأكيد الحظر؟' : 'تأكيد رفع الحظر؟')) return;

    var id = row.getAttribute('data-id');
    var result = await SanaiUi.withButton(btn, 'جارٍ التنفيذ…', function () {
      return SanaiApi.post('admin/users/' + encodeURIComponent(id) + (blocking ? '/block' : '/unblock'));
    });
    if (result.ok) {
      SanaiUi.toast(blocking ? 'تم حظر المستخدم.' : 'تم رفع الحظر.');
      load();
    } else {
      SanaiUi.toast(result.error.message, 'error');
      if (SanaiUi.isStale(result.error)) load(); // e.g. already blocked by another admin
    }
  });

  load();
})();
