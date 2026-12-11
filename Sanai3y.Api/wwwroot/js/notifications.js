/*
 * Sanai3y notification bell.
 * Loads the signed-in user's notifications, renders the dropdown, marks them read,
 * and prepends new ones pushed over SignalR (SanaiRealtime -> "sanai3y:notification").
 */
(function (global) {
    'use strict';

    const { $, el, clear, timeAgo } = global.SanaiUi;

    let items = [];
    let open = false;

    function unreadCount() {
        return items.filter((n) => !n.isRead).length;
    }

    function paintBadge() {
        const badge = $('#notif-count');
        if (!badge) return;
        const count = unreadCount();
        badge.hidden = count === 0;
        badge.textContent = count > 9 ? '9+' : String(count);
    }

    function paintList() {
        const list = $('#notif-list');
        const empty = $('#notif-empty');
        if (!list) return;

        clear(list);
        if (!items.length) {
            if (empty) empty.hidden = false;
            return;
        }
        if (empty) empty.hidden = true;

        items.forEach((n) => {
            const li = el('li', null,
                el('a', {
                    class: 'bell-item' + (n.isRead ? '' : ' unread'),
                    href: n.link || '#',
                    dataset: { id: n.id }
                },
                    el('span', { class: 'bi-ico', 'aria-hidden': 'true' }, '•'),
                    el('span', { class: 'bi-body' },
                        el('p', null, n.text),
                        el('time', null, timeAgo(n.createdAt))
                    )
                )
            );
            const link = li.firstChild;
            link.addEventListener('click', () => markRead(n));
            list.appendChild(li);
        });
    }

    async function markRead(notification) {
        if (notification.isRead) return;
        notification.isRead = true;
        paintBadge();
        paintList();
        try { await global.SanaiApi.post(`/api/notifications/${notification.id}/read`); }
        catch { /* the badge will resync on next load */ }
    }

    async function load() {
        if (!global.SanaiSession.current()) return;
        try {
            items = await global.SanaiApi.get('/api/notifications') || [];
            items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            paintBadge();
            if (open) paintList();
        } catch { /* unauthenticated or offline: keep the bell quiet */ }
    }

    function show() {
        const bell = $('#notification-bell');
        if (bell) bell.hidden = !global.SanaiSession.current();
        if (global.SanaiSession.current()) load();
    }

    function togglePanel(force) {
        const panel = $('#notif-panel');
        const toggle = $('#notif-toggle');
        if (!panel) return;
        open = force === undefined ? panel.hidden : force;
        panel.hidden = !open;
        if (toggle) toggle.setAttribute('aria-expanded', String(open));
        if (open) paintList();
    }

    function prepend(notification) {
        if (!notification) return;
        const exists = items.some((n) => n.id === notification.id);
        if (exists) return;
        items.unshift(Object.assign({ isRead: false }, notification));
        paintBadge();
        if (open) paintList();
    }

    function wire() {
        const toggle = $('#notif-toggle');
        if (toggle) {
            toggle.addEventListener('click', (e) => { e.stopPropagation(); togglePanel(); });
        }

        const readAll = $('#notif-read-all');
        if (readAll) {
            readAll.addEventListener('click', async () => {
                const unread = items.filter((n) => !n.isRead);
                items.forEach((n) => { n.isRead = true; });
                paintBadge();
                paintList();
                await Promise.all(unread.map((n) =>
                    global.SanaiApi.post(`/api/notifications/${n.id}/read`).catch(() => { })));
            });
        }

        document.addEventListener('click', (e) => {
            const bell = $('#notification-bell');
            if (bell && !bell.contains(e.target)) togglePanel(false);
        });

        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') togglePanel(false); });

        global.addEventListener('sanai3y:notification', (e) => prepend(e.detail));
        global.addEventListener('sanai3y:auth', show);
    }

    function init() {
        wire();
        show();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
