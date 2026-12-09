/*
 * Sanai3y home page.
 * Fills the hero search dropdowns from the lookup endpoints, renders the top
 * specializations as cards, and forwards the search to the worker results page.
 */
(function (global) {
    'use strict';

    const { $, $$, el, clear } = global.SanaiUi;

    // Small glyph per profession (matched on the Arabic name, most specific first).
    const professionIcons = [
        ['سباك', '🚰'],
        ['كهرب', '💡'],
        ['تكييف', '❄️'],
        ['تبريد', '❄️'],
        ['نجار', '🪚'],
        ['دهان', '🖌️'],
        ['سباكة', '🚰'],
        ['نجارة', '🪚'],
        ['دهانات', '🖌️'],
        ['ألوميتال', '🪟'],
        ['حداد', '🔧'],
        ['كهرباء', '💡'],
        ['بلاط', '🧱'],
        ['محارة', '🧱']
    ];

    let professions = [];

    function iconFor(name) {
        const label = global.SanaiUi.label(name);
        const match = professionIcons.find(([key]) => label.indexOf(key) !== -1);
        return match ? match[1] : '🛠️';
    }

    function countLabel(count) {
        return `${count} فني متاح`;
    }

    function renderProfessionCards() {
        const grid = $('#profession-cards');
        if (!grid) return;
        clear(grid);

        const featured = professions.slice(0, 4);
        featured.forEach((profession) => {
            const name = global.SanaiUi.label(profession.name);
            const card = el('a', {
                class: 'card card-hover profession-card',
                href: `/workers?profession=${profession.id}`
            },
                el('span', { class: 'profession-ico', 'aria-hidden': 'true' }, iconFor(profession.name)),
                el('h3', null, name),
                el('p', { class: 'muted small' }, `احجز أفضل ${name} في منطقتك بأسعار عادلة.`),
                el('span', { class: 'profession-foot' },
                    el('span', { class: 'muted tiny' }, 'عرض المتاحين'),
                    el('span', { 'aria-hidden': 'true' }, '←'))
            );
            grid.appendChild(card);
        });
    }

    function bindCities() {
        const city = $('#home-city');
        const district = $('#home-district');
        global.SanaiLookups.fillCities(city, null, 'كل المحافظات').catch(() => { });
        global.SanaiLookups.fillProfessions($('#home-profession'), null, 'كل التخصصات').catch(() => { });
        global.SanaiLookups.bindCityDistrict(city, district, 'كل المناطق');
    }

    function submit(event) {
        event.preventDefault();
        const params = new URLSearchParams();
        const city = $('#home-city').value;
        const district = $('#home-district').value;
        const profession = $('#home-profession').value;
        if (city) params.set('city', city);
        if (district) params.set('district', district);
        if (profession) params.set('profession', profession);

        const query = params.toString();
        global.location.href = '/workers' + (query ? '?' + query : '');
    }

    function bindQuickLinks() {
        $$('[data-quick]').forEach((button) => {
            button.addEventListener('click', () => {
                const wanted = button.dataset.quick;
                const profession = professions.find((p) => p.name.indexOf(wanted) !== -1);
                if (profession) {
                    global.location.href = `/workers?profession=${profession.id}`;
                } else {
                    global.location.href = `/workers?search=${encodeURIComponent(wanted)}`;
                }
            });
        });
    }

    async function init() {
        bindCities();
        bindQuickLinks();

        const form = $('#home-search-form');
        if (form) form.addEventListener('submit', submit);

        try {
            professions = await global.SanaiLookups.professions();
            renderProfessionCards();
        } catch { /* the hero still works without the cards */ }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
