/*
 * Sanai3y worker search.
 * Reads the filter state from the query string, calls GET /api/workers, and renders
 * the result cards and pager. Filters update the URL so a search can be shared.
 */
(function (global) {
    'use strict';

    const { $, el, clear, formatNumber, stars, avatar, label, statusBadge } = global.SanaiUi;

    const PAGE_SIZE = 9;

    function readFilters() {
        const params = new URLSearchParams(global.location.search);
        return {
            search: params.get('search') || '',
            city: params.get('city') || '',
            district: params.get('district') || '',
            profession: params.get('profession') || '',
            minRating: params.get('minRating') || '',
            available: params.get('available') === 'true',
            page: Math.max(1, Number(params.get('page')) || 1)
        };
    }

    function applyToControls(filters) {
        $('#f-search').value = filters.search;
        $('#f-rating').value = filters.minRating;
        $('#f-available').checked = filters.available;
    }

    function buildQuery(filters) {
        const params = new URLSearchParams();
        if (filters.search) params.set('search', filters.search);
        if (filters.city) params.set('city', filters.city);
        if (filters.district) params.set('district', filters.district);
        if (filters.profession) params.set('profession', filters.profession);
        if (filters.minRating) params.set('minRating', filters.minRating);
        if (filters.available) params.set('available', 'true');
        if (filters.page > 1) params.set('page', filters.page);
        return params;
    }

    function navigate(filters) {
        const query = buildQuery(filters).toString();
        global.location.href = '/workers' + (query ? '?' + query : '');
    }

    // ---------------------------------------------------------- rendering

    function workerCard(worker) {
        const professions = (worker.professions || []).map(label).join(' · ');
        const avatarPhoto = worker.photoUrl || null;

        return el('a', { class: 'worker-card card card-hover', href: `/workers/${encodeURIComponent(worker.id)}` },
            el('div', { class: 'wc-main' },
                avatar(worker.fullName, avatarPhoto, 'avatar-lg'),
                el('div', { class: 'wc-body' },
                    el('div', { class: 'wc-title' },
                        el('h3', null, worker.fullName),
                        worker.isAvailable
                            ? el('span', { class: 'pill pill-open' }, 'متاح الآن')
                            : el('span', { class: 'pill pill-muted' }, 'مشغول')
                    ),
                    el('p', { class: 'wc-prof muted' }, professions || 'حرفي'),
                    el('div', { class: 'wc-meta' },
                        el('span', { class: 'wc-rating' },
                            stars(worker.avgRating),
                            el('span', { class: 'muted small' },
                                `${(Number(worker.avgRating) || 0).toFixed(1)} (${formatNumber(worker.ratingCount)} تقييم)`)
                        ),
                        el('span', { class: 'chip' }, `📍 ${label(worker.cityName)}`),
                        el('span', { class: 'chip' }, `${formatNumber(worker.experienceYears)} سنة خبرة`),
                        el('span', { class: 'chip' }, `${formatNumber(worker.completedJobsCount)} مهمة منجزة`)
                    )
                )
            ),
            el('span', { class: 'wc-cta btn btn-light btn-sm' }, 'عرض الملف')
        );
    }

    function renderSkeleton() {
        const list = $('#workers-list');
        clear(list);
        for (let i = 0; i < 3; i++) {
            list.appendChild(el('div', { class: 'card' },
                el('div', { class: 'skeleton', style: 'height:64px;width:64px;border-radius:16px;' }),
                el('div', { class: 'skeleton mt-2', style: 'height:14px;width:60%;' }),
                el('div', { class: 'skeleton mt-1', style: 'width:40%;' })
            ));
        }
    }

    function renderPager(result) {
        const pager = $('#pager');
        clear(pager);
        pager.hidden = result.totalPages <= 1;

        if (result.totalPages <= 1) return;

        const filters = readFilters();
        const go = (page) => {
            filters.page = page;
            navigate(filters);
        };

        pager.appendChild(el('button', {
            type: 'button', class: 'btn btn-ghost btn-sm', disabled: !result.hasPreviousPage,
            onclick: () => go(result.page - 1)
        }, 'السابق'));

        const pages = [];
        for (let i = 1; i <= result.totalPages; i++) pages.push(i);
        pages.forEach((page) => {
            pager.appendChild(el('button', {
                type: 'button',
                class: 'pager-num' + (page === result.page ? ' active' : ''),
                'aria-current': page === result.page ? 'page' : null,
                onclick: () => go(page)
            }, String(page)));
        });

        pager.appendChild(el('button', {
            type: 'button', class: 'btn btn-ghost btn-sm', disabled: !result.hasNextPage,
            onclick: () => go(result.page + 1)
        }, 'التالي'));
    }

    async function load() {
        const filters = readFilters();
        applyToControls(filters);

        const apiParams = new URLSearchParams({
            page: String(filters.page),
            pageSize: String(PAGE_SIZE)
        });
        if (filters.search) apiParams.set('search', filters.search);
        if (filters.city) apiParams.set('cityId', filters.city);
        if (filters.district) apiParams.set('districtId', filters.district);
        if (filters.profession) apiParams.set('professionId', filters.profession);
        if (filters.minRating) apiParams.set('minRating', filters.minRating);
        if (filters.available) apiParams.set('isAvailable', 'true');

        renderSkeleton();
        const errorBox = $('#results-error');
        errorBox.hidden = true;

        try {
            const result = await global.SanaiApi.get('/api/workers?' + apiParams.toString());
            const items = result.items || [];
            const list = $('#workers-list');
            clear(list);

            const count = $('#results-count');
            count.hidden = false;
            count.textContent = `${formatNumber(result.totalCount)} فني`;
            $('#results-title').textContent = filters.profession
                ? `${label((await professionName(filters.profession))) || 'النتائج'}`
                : 'كل الفنيين';

            if (!items.length) {
                $('#workers-empty').classList.remove('is-hidden');
                $('#pager').hidden = true;
                return;
            }

            $('#workers-empty').classList.add('is-hidden');
            items.forEach((worker) => list.appendChild(workerCard(worker)));
            renderPager(result);
        } catch (error) {
            clear($('#workers-list'));
            errorBox.hidden = false;
            errorBox.textContent = global.SanaiUi.errorMessage(error);
            $('#pager').hidden = true;
        }
    }

    async function professionName(id) {
        try {
            const list = await global.SanaiLookups.professions();
            const match = list.find((p) => String(p.id) === String(id));
            return match ? match.name : '';
        } catch { return ''; }
    }

    // ------------------------------------------------------------- wiring

    function collectAndNavigate(resetPage) {
        const filters = readFilters();
        filters.search = $('#f-search').value.trim();
        filters.city = $('#f-city').value;
        filters.district = $('#f-district').value;
        filters.profession = $('#f-profession').value;
        filters.minRating = $('#f-rating').value;
        filters.available = $('#f-available').checked;
        if (resetPage !== false) filters.page = 1;
        navigate(filters);
    }

    async function init() {
        const filters = readFilters();

        const city = $('#f-city');
        const district = $('#f-district');
        const profession = $('#f-profession');

        await Promise.all([
            global.SanaiLookups.fillCities(city, filters.city, 'كل المحافظات'),
            global.SanaiLookups.fillProfessions(profession, filters.profession, 'كل التخصصات')
        ]);
        if (filters.city) {
            await global.SanaiLookups.fillDistricts(district, filters.city, filters.district, 'كل المناطق');
        } else {
            await global.SanaiLookups.fillDistricts(district, null, null, 'كل المناطق');
        }

        city.addEventListener('change', async () => {
            await global.SanaiLookups.fillDistricts(district, city.value, null, 'كل المناطق');
            collectAndNavigate();
        });
        district.addEventListener('change', () => collectAndNavigate());
        profession.addEventListener('change', () => collectAndNavigate());
        $('#f-rating').addEventListener('change', () => collectAndNavigate());
        $('#f-available').addEventListener('change', () => collectAndNavigate());

        let searchTimer = null;
        $('#f-search').addEventListener('input', () => {
            global.clearTimeout(searchTimer);
            searchTimer = global.setTimeout(() => collectAndNavigate(), 450);
        });

        const reset = () => { global.location.href = '/workers'; };
        $('#filters-reset').addEventListener('click', reset);
        $('#empty-reset').addEventListener('click', reset);

        load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
