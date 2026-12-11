/*
 * Sanai3y worker public profile.
 * Loads GET /api/workers/{id} and renders the identity block, bio, specialties,
 * service areas and the reviews the API already embeds.
 */
(function (global) {
    'use strict';

    const { $, el, clear, formatNumber, stars, avatar, label, timeAgo, errorMessage } = global.SanaiUi;

    function setText(selector, value) {
        const node = $(selector);
        if (node) node.textContent = value;
    }

    function chip(text) {
        return el('span', { class: 'chip' }, text);
    }

    function renderReviews(reviews) {
        const list = $('#reviews-list');
        const empty = $('#reviews-empty');
        clear(list);

        const visible = (reviews || []).slice(0, 20);
        setText('#reviews-count', formatNumber((reviews || []).length));

        if (!visible.length) {
            empty.classList.remove('is-hidden');
            return;
        }
        empty.classList.add('is-hidden');

        visible.forEach((review) => {
            list.appendChild(el('article', { class: 'review-item' },
                el('div', { class: 'review-head' },
                    avatar(review.customerName, null, 'avatar-sm'),
                    el('div', { class: 'review-meta' },
                        el('strong', null, review.customerName),
                        el('span', { class: 'muted tiny' }, timeAgo(review.createdAt))
                    ),
                    el('span', { class: 'spacer' }),
                    el('span', { class: 'review-stars' }, stars(review.stars))
                ),
                review.comment
                    ? el('p', { class: 'review-text' }, review.comment)
                    : el('p', { class: 'review-text muted' }, 'بدون تعليق.')
            ));
        });
    }

    function render(worker) {
        document.title = `${worker.fullName} - صنايعي`;
        setText('#crumb-name', worker.fullName);
        setText('#worker-name', worker.fullName);

        const avatarNode = $('#worker-avatar');
        clear(avatarNode);
        if (worker.photoUrl) {
            avatarNode.appendChild(el('img', { src: global.SanaiUi.resolveImage(worker.photoUrl), alt: worker.fullName }));
        } else {
            avatarNode.textContent = (worker.fullName || '?').charAt(0);
        }

        setText('#worker-professions', (worker.professions || []).map(label).join(' · ') || 'حرفي');

        const availability = $('#worker-availability');
        availability.textContent = worker.isAvailable ? 'متاح الآن' : 'مشغول حاليًا';
        availability.className = 'pill ' + (worker.isAvailable ? 'pill-open' : 'pill-muted');

        const starsNode = $('#worker-stars');
        clear(starsNode);
        starsNode.appendChild(stars(worker.avgRating));

        setText('#worker-rating', (Number(worker.avgRating) || 0).toFixed(1));
        setText('#worker-rating-count', `${formatNumber(worker.ratingCount)} تقييم`);

        setText('#stat-exp', formatNumber(worker.experienceYears));
        setText('#stat-jobs', formatNumber(worker.completedJobsCount));
        setText('#stat-rating', (Number(worker.avgRating) || 0).toFixed(1));

        setText('#worker-bio', worker.bio && worker.bio.trim() ? worker.bio : 'لم يضف هذا الحرفي نبذة بعد.');
        setText('#worker-city', label(worker.cityName));

        const specialties = $('#worker-specialties');
        clear(specialties);
        (worker.professions || []).forEach((p) => specialties.appendChild(el('span', { class: 'chip active' }, label(p))));

        const districts = $('#worker-districts');
        clear(districts);
        const areaList = worker.districts || [];
        if (!areaList.length) districts.appendChild(chip('غير محدد'));
        areaList.forEach((d) => districts.appendChild(chip(label(d))));

        renderReviews(worker.reviews);

        $('#profile-loading').hidden = true;
        $('#profile-content').hidden = false;
    }

    async function init() {
        const root = $('#worker-profile');
        if (!root) return;
        const workerId = root.dataset.workerId;

        try {
            const worker = await global.SanaiApi.get(`/api/workers/${encodeURIComponent(workerId)}`);
            render(worker);
        } catch (error) {
            $('#profile-loading').hidden = true;
            const box = $('#profile-error');
            box.hidden = false;
            box.textContent = error.status === 404
                ? 'هذا الحرفي غير موجود أو غير متاح حالياً.'
                : errorMessage(error);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
