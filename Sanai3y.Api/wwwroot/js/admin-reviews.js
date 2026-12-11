/*
 * Sanai3y admin reviews.
 * Lists every review (visible and hidden) from GET /api/admin/reviews and lets the admin
 * hide a review through POST /api/admin/reviews/{id}/hide. Hiding is one-way.
 */
(function (global) {
    'use strict';

    const { $, el, clear, formatDate, formatNumber, stars, avatar, setBusy, errorMessage, alert, toast } = global.SanaiUi;

    let page = 1;
    const pageSize = 10;

    function reviewCard(review) {
        const card = el('article', { class: 'card review-admin-card' + (review.isHidden ? ' is-hidden-review' : '') });

        card.appendChild(el('div', { class: 'review-admin-head' },
            el('div', { class: 'review-admin-people' },
                el('div', { class: 'mini-user-body' },
                    el('strong', null, review.workerName),
                    el('span', { class: 'muted tiny' }, `قيّم بواسطة ${review.customerName}`)
                )
            ),
            el('div', { class: 'review-admin-meta' },
                stars(review.stars),
                review.isHidden ? el('span', { class: 'pill pill-rejected tiny' }, 'مخفي') : null
            )
        ));

        card.appendChild(el('p', { class: 'review-admin-comment' }, review.comment || 'بدون تعليق.'));

        const foot = el('div', { class: 'review-admin-foot' },
            el('span', { class: 'muted tiny' }, `${formatDate(review.createdAt)} · طلب #${formatNumber(review.jobRequestId)}`)
        );
        if (!review.isHidden) {
            foot.appendChild(el('button', {
                class: 'btn btn-link danger btn-sm', type: 'button',
                onclick: () => openHide(review)
            }, 'إخفاء التقييم'));
        }
        card.appendChild(foot);
        return card;
    }

    function openHide(review) {
        const body = $('#hide-modal-body');
        clear(body);

        const confirm = el('button', { class: 'btn btn-danger', type: 'button' }, 'نعم، أخفِ التقييم');
        confirm.addEventListener('click', async () => {
            setBusy(confirm, true, 'جارٍ الإخفاء…');
            try {
                await global.SanaiApi.post(`/api/admin/reviews/${review.id}/hide`);
                review.isHidden = true;
                toast('تم إخفاء التقييم.', 'info');
                closeHide();
                paint();
            } catch (err) {
                setBusy(confirm, false);
                toast(errorMessage(err), 'error');
            }
        });

        body.appendChild(el('div', { class: 'stack' },
            el('p', null, `سيتم إخفاء تقييم ${review.customerName} عن ${review.workerName} ولن يظهر للزوار.`),
            el('div', { class: 'admin-modal-actions' },
                confirm,
                el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeHide }, 'تراجع'))
        ));
        $('#hide-modal').hidden = false;
    }

    function closeHide() { $('#hide-modal').hidden = true; }

    let items = [];

    function paint() {
        const list = $('#reviews-list');
        clear(list);
        if (!items.length) {
            $('#reviews-empty').classList.remove('is-hidden');
            return;
        }
        $('#reviews-empty').classList.add('is-hidden');
        items.forEach((review) => list.appendChild(reviewCard(review)));
    }

    function paintPager(result) {
        const pager = $('#reviews-pager');
        clear(pager);
        if (!result || result.totalPages <= 1) { pager.hidden = true; return; }
        pager.hidden = false;
        pager.appendChild(el('button', {
            class: 'btn btn-ghost btn-sm', type: 'button', disabled: !result.hasPreviousPage,
            onclick: () => { page = Math.max(1, page - 1); load(); }
        }, 'السابق ←'));
        pager.appendChild(el('span', { class: 'muted small' }, `صفحة ${formatNumber(result.page)} من ${formatNumber(result.totalPages)}`));
        pager.appendChild(el('button', {
            class: 'btn btn-ghost btn-sm', type: 'button', disabled: !result.hasNextPage,
            onclick: () => { page += 1; load(); }
        }, '→ التالي'));
    }

    async function load() {
        const box = $('#reviews-error');
        box.hidden = true;
        try {
            const result = await global.SanaiApi.get(`/api/admin/reviews?page=${page}&pageSize=${pageSize}`);
            items = (result && result.items) || [];
            paint();
            paintPager(result);
        } catch (error) {
            box.hidden = false;
            box.textContent = errorMessage(error);
        }
    }

    function init() {
        if (!$('#reviews-list')) return;
        document.addEventListener('click', (event) => {
            if (event.target.matches('[data-close-hide-modal]')) closeHide();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !$('#hide-modal').hidden) closeHide();
        });
        load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
