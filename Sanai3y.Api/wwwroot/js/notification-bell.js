// Sanai3y.Api/wwwroot/js/notification-bell.js
// Script of the _NotificationBell partial: loads GET notifications, shows the unread count,
// opens the dropdown, marks an item read (POST notifications/{id}/read) and follows its link.
// A live push ('sanai3y:notification') simply reloads the list, so it works with any payload shape.
(function () {
  'use strict';

  var root = document.getElementById('s3-bell');
  if (!root || !window.SanaiAuth || !window.SanaiAuth.isLoggedIn()) return;

  var button = document.getElementById('s3-bell-btn');
  var badge = document.getElementById('s3-bell-count');
  var panel = document.getElementById('s3-bell-panel');
  var list = document.getElementById('s3-bell-list');
  var esc = window.SanaiUi.escapeHtml;
  var items = [];

  function render() {
    var unread = items.filter(function (n) { return !n.isRead; }).length;
    badge.textContent = unread > 99 ? '99+' : String(unread);
    badge.hidden = unread === 0;
    button.setAttribute('aria-label', unread ? 'الإشعارات (' + unread + ' غير مقروء)' : 'الإشعارات');

    if (!items.length) {
      list.innerHTML = '<li class="s3-bell__empty">لا توجد إشعارات حتى الآن.</li>';
      return;
    }
    list.innerHTML = items.map(function (n) {
      return '<li><button type="button" class="s3-bell__item' + (n.isRead ? '' : ' is-unread') + '" data-id="' + esc(n.id) + '">' +
        '<span class="s3-bell__text">' + esc(window.SanaiUi.translate(n.text)) + '</span>' +
        '<span class="s3-bell__time">' + esc(window.SanaiUi.formatDate(n.createdAt, true)) + '</span>' +
        '</button></li>';
    }).join('');
  }

  async function load() {
    try {
      var data = await window.SanaiApi.get('notifications');
      items = Array.isArray(data) ? data : (data && data.items) || [];
      render();
    } catch (e) {
      list.innerHTML = '<li class="s3-bell__empty">' + esc(e.message) + '</li>';
    }
  }

  function setOpen(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  button.addEventListener('click', function (e) {
    e.stopPropagation();
    var willOpen = panel.hidden;
    setOpen(willOpen);
    if (willOpen) load();
  });

  list.addEventListener('click', async function (e) {
    var el = e.target.closest('.s3-bell__item');
    if (!el) return;
    var id = el.getAttribute('data-id');
    var item = items.filter(function (n) { return String(n.id) === id; })[0];
    if (!item) return;
    try {
      if (!item.isRead) await window.SanaiApi.post('notifications/' + id + '/read');
    } catch (err) { /* navigating matters more than the read flag */ }
    var link = window.SanaiAuth.safeReturnUrl(item.link);
    if (link) window.location.assign(link);
    else { item.isRead = true; render(); }
  });

  document.addEventListener('click', function (e) { if (!root.contains(e.target)) setOpen(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });

  document.addEventListener('sanai3y:notification', function (e) {
    var data = e.detail && e.detail.data;
    if (data && data.text) window.SanaiUi.toast(window.SanaiUi.translate(data.text));
    load();
  });
  document.addEventListener('sanai3y:reconnected', load);

  load();
})();
