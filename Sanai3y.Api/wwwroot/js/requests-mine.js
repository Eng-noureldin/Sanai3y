/*
 * Sanai3y "my requests" page.
 * Loads GET /api/requests/mine, shows KPI counters, filters by status in the browser,
 * and renders each request as a card linking to its details page.
 */
(function (global) {
    'use strict';

    const { $, $$, el, clear, formatNumber, timeAgo, countdown, statusBadge, label, errorMessage, emptyState } = global.SanaiUi;

    let requests = [];
    let activeStatus = '';

    function professionIcon(name) {
        const text = label(name);
        if (text.indexOf('سباك') !== -1) return '🚰';
        if (text.indexOf('كهرب') !== -1) return '💡';
        if (text.indexOf('تكييف') !== -1 || text.indexOf('تبريد') !== -1) return '❄️';
        if (text.indexOf('نجار') !== -1) return '🪚';
        if (text.indexOf('دهان') !== -1) return '🖌️';
        return '🛠️';
    }

    function refreshKpis() {
        $('#kpi-total').textContent = formatNumber(requests.length);
        $('#kpi-quotes').textContent = formatNumber(requests.filter((r) => r.quotesCount > 0 && r.status === 'Open').length);
        $('#kpi-active').textContent = formatNumber(requests.filter((r) => r.status === 'Agreed').length);
    }

    function requestCard(request) {
        const isOpen = request.status === 'Open';
        const meta = el('div', { class: 'req-meta' },
            el('span', { class: 'muted small' }, `#${request.id}`),
            el('span', { class: 'pill pill-muted tiny' }, label(request.professionName))
        );

        const side = el('div', { class: 'req-side' },
            el('span', { class: 'req-ico', 'aria-hidden': 'true' }, professionIcon(request.professionName)),
            statusBadge(request.status)
        );

        const body = el('div', { class: 'req-body' },
            meta,
            el('h3', { class: 'req-title' }, request.description),
            el('div', { class: 'req-loc muted small' }, `📍 ${label(request.districtName)}`),
            el('div', { class: 'req-foot' },
                isOpen
                    ? el('span', { class: 'chip' }, `⏱️ متبقي ${countdown(request.expiresAt)}`)
                    : el('span', { class: 'muted tiny' }, `نُشر ${timeAgo(request.createdAt)}`),
                el('span', {
                    class: 'chip' + (request.quotesCount > 0 ? ' active' : '')
                }, `💬 ${formatNumber(request.quotesCount)} عرض`)
            )
        );

        return el('article', { class: 'card request-card' },
            el('div', { class: 'req-main' }, side, body),
            el('a', {
                class: 'btn ' + (isOpen ? 'btn-primary' : 'btn-ghost') + ' btn-sm req-cta',
                href: `/requests/${request.id}`
            }, 'عرض التفاصيل والعروض', el('span', { 'aria-hidden': 'true' }, '←'))
        );
    }

    function render() {
        const list = $('#requests-list');
        clear(list);

        const filtered = activeStatus
            ? requests.filter((r) => r.status === activeStatus)
            : requests;

        const empty = $('#requests-empty');
        if (!filtered.length) {
            empty.classList.remove('is-hidden');
            return;
        }
        empty.classList.add('is-hidden');
        filtered.forEach((request) => list.appendChild(requestCard(request)));
    }

    function wireTabs() {
        $$('#status-tabs button').forEach((button) => {
            button.addEventListener('click', () => {
                $$('#status-tabs button').forEach((b) => b.classList.remove('active'));
                button.classList.add('active');
                activeStatus = button.dataset.status;
                render();
            });
        });
    }

    async function load() {
        const errorBox = $('#requests-error');
        errorBox.hidden = true;
        try {
            const result = await global.SanaiApi.get('/api/requests/mine?pageSize=100');
            requests = Array.isArray(result) ? result : (result.items || []);
            requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            refreshKpis();
            render();
        } catch (error) {
            errorBox.hidden = false;
            errorBox.textContent = errorMessage(error);
        }
    }

    function init() {
        if (!$('#requests-list')) return;
        wireTabs();
        load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
