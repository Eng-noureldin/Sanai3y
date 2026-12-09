/*
 * Sanai3y admin dashboard.
 * Loads GET /api/admin/stats and the first page of users, then fills the KPI cards,
 * the request-status breakdown and a short "latest users" list. Also refreshes the
 * pending-verification badge shown in the admin navigation.
 */
(function (global) {
    'use strict';

    const { $, el, clear, formatDate, formatNumber, avatar, statusBadge, errorMessage } = global.SanaiUi;

    function fillKpis(stats) {
        $('#k-users').textContent = formatNumber(stats.totalUsers);
        $('#k-users-sub').textContent = `${formatNumber(stats.totalCustomers)} عميل · ${formatNumber(stats.totalWorkers)} فني`;
        $('#k-approved').textContent = formatNumber(stats.approvedWorkers);
        $('#k-pending').textContent = formatNumber(stats.pendingVerifications);
        $('#k-blocked').textContent = formatNumber(stats.blockedUsers);
        $('#k-requests').textContent = formatNumber(stats.totalRequests);
        $('#k-requests-sub').textContent = `${formatNumber(stats.openRequests)} مفتوح الآن`;
        $('#k-quotes').textContent = formatNumber(stats.totalQuotes);
        $('#k-quotes-sub').textContent = `${formatNumber(stats.totalReviews)} تقييم مسجل`;
    }

    function paintStatusBars(stats) {
        const rows = [
            { key: 'Completed', value: stats.completedRequests },
            { key: 'Agreed', value: stats.agreedRequests },
            { key: 'Open', value: stats.openRequests },
            { key: 'Cancelled', value: stats.cancelledRequests },
            { key: 'Expired', value: stats.expiredRequests }
        ];
        const total = rows.reduce((sum, row) => sum + (row.value || 0), 0) || 1;

        const wrap = $('#status-bars');
        clear(wrap);
        if (!rows.some((row) => row.value)) {
            wrap.appendChild(el('p', { class: 'muted small mb-0' }, 'لا توجد طلبات مسجلة بعد.'));
            return;
        }

        rows.forEach((row) => {
            const percent = Math.round(((row.value || 0) / total) * 100);
            const chip = statusBadge(row.key);
            chip.classList.add('quirky');
            wrap.appendChild(el('div', { class: 'status-bar-row' },
                el('div', { class: 'status-bar-head' },
                    el('div', { class: 'status-bar-label' }, chip, el('span', { class: 'muted tiny' }, `${formatNumber(row.value)} طلب`)),
                    el('strong', { class: 'status-bar-percent', dir: 'ltr' }, `${formatNumber(percent)}%`)
                ),
                el('div', { class: 'progress ' + row.key.toLowerCase() },
                    el('span', { style: `width:${percent}%` }))
            ));
        });
    }

    function paintRecentUsers(users) {
        const wrap = $('#recent-users');
        clear(wrap);
        if (!users.length) {
            $('#recent-empty').classList.remove('is-hidden');
            return;
        }
        $('#recent-empty').classList.add('is-hidden');

        users.slice(0, 6).forEach((user) => {
            wrap.appendChild(el('div', { class: 'mini-user' },
                avatar(user.fullName, null),
                el('div', { class: 'mini-user-body' },
                    el('strong', null, user.fullName),
                    el('span', { class: 'muted tiny', dir: 'ltr' }, user.email)
                ),
                el('span', { class: 'pill pill-muted tiny' }, roleLabel(user.role))
            ));
        });
    }

    function roleLabel(role) {
        return { Customer: 'عميل', Worker: 'فني', Admin: 'مدير' }[role] || role;
    }

    async function load() {
        try {
            const [stats, users] = await Promise.all([
                global.SanaiApi.get('/api/admin/stats'),
                global.SanaiApi.get('/api/admin/users?page=1&pageSize=6')
            ]);
            fillKpis(stats);
            paintStatusBars(stats);
            paintRecentUsers((users && users.items) || []);
        } catch (error) {
            const box = $('#stats-error');
            box.hidden = false;
            box.textContent = errorMessage(error);
        }
    }

    function init() {
        if (!$('#admin-kpis')) return;
        $('#hero-date').textContent = formatDate(new Date());
        load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
