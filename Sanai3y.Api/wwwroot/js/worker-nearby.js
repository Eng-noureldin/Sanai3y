/*
 * Sanai3y worker nearby requests.
 * Loads GET /api/requests/nearby and lists the open requests that match the worker's
 * professions and districts, each linking to the request details to submit a quote.
 */
(function (global) {
    'use strict';

    const { $, el, clear, formatNumber, timeAgo, countdown, label, statusBadge, errorMessage } = global.SanaiUi;

    function professionIcon(name) {
        const text = label(name);
        if (text.indexOf('سباك') !== -1) return '🚰';
        if (text.indexOf('كهرب') !== -1) return '💡';
        if (text.indexOf('تكييف') !== -1) return '❄️';
        if (text.indexOf('نجار') !== -1) return '🪚';
        if (text.indexOf('دهان') !== -1) return '🖌️';
        return '🛠️';
    }

    function requestCard(request) {
        return el('article', { class: 'card request-card nearby-card' },
            el('div', { class: 'req-main' },
                el('span', { class: 'req-ico', 'aria-hidden': 'true' }, professionIcon(request.professionName)),
                el('div', { class: 'req-body' },
                    el('div', { class: 'req-meta' },
                        el('span', { class: 'pill pill-muted tiny' }, label(request.professionName)),
                        statusBadge(request.status)
                    ),
                    el('h3', { class: 'req-title' }, request.description),
                    el('div', { class: 'req-loc muted small' }, `📍 ${label(request.districtName)}`),
                    el('div', { class: 'req-foot' },
                        el('span', { class: 'chip' }, `⏱️ متبقي ${countdown(request.expiresAt)}`),
                        el('span', { class: 'chip' }, `💬 ${formatNumber(request.quotesCount)} عرض مقدم`),
                        el('span', { class: 'muted tiny' }, `نُشر ${timeAgo(request.createdAt)}`)
                    )
                )
            ),
            el('a', { class: 'btn btn-primary btn-sm req-cta', href: `/requests/${request.id}` },
                'عرض وتقديم عرض', el('span', { 'aria-hidden': 'true' }, '←'))
        );
    }

    async function load() {
        const notice = $('#nearby-notice');
        const errorBox = $('#nearby-error');
        notice.hidden = true;
        errorBox.hidden = true;
        try {
            const result = await global.SanaiApi.get('/api/requests/nearby?pageSize=24');
            const items = Array.isArray(result) ? result : (result.items || []);
            const list = $('#nearby-list');
            clear(list);

            if (!items.length) {
                $('#nearby-empty').classList.remove('is-hidden');
                return;
            }
            $('#nearby-empty').classList.add('is-hidden');
            items.forEach((request) => list.appendChild(requestCard(request)));
        } catch (error) {
            // A worker whose account is not approved cannot list requests.
            if (/not approved/i.test(error.message)) {
                notice.hidden = false;
                notice.textContent = 'حسابك غير معتمد لتصفح الطلبات. أكمل توثيق حسابك أولًا.';
                $('#nearby-empty').classList.add('is-hidden');
                return;
            }
            errorBox.hidden = false;
            errorBox.textContent = errorMessage(error);
        }
    }

    function init() {
        if ($('#nearby-list')) load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
