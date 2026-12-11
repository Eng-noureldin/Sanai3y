// Sanai3y lookups.
// Loads cities, districts (per city) and professions from the public lookup endpoints,
// caches them for the page lifetime, and fills <select> elements from them.
//   await SanaiLookups.cities();                 // [{ id, name }, ...]
//   await SanaiLookups.fillCities(selectEl, selectedId, 'كل المحافظات');
//   await SanaiLookups.fillDistricts(selectEl, cityId, selectedId, 'كل المناطق');
//   await SanaiLookups.fillProfessions(selectEl, selectedId, 'كل التخصصات');
(function (global) {
    'use strict';

    const cache = { cities: null, professions: null, districts: new Map() };

    function withPlaceholder(items, placeholder, value) {
        if (placeholder === undefined) return items;
        return [{ id: value === undefined ? '' : value, name: placeholder }].concat(items);
    }

    function option(item, selected) {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = global.SanaiUi ? global.SanaiUi.label(item.name) : item.name;
        if (selected !== undefined && selected !== null && String(selected) === String(item.id)) {
            opt.selected = true;
        }
        return opt;
    }

    function fill(select, items, selected, placeholder, placeholderValue) {
        if (!select) return;
        select.innerHTML = '';
        withPlaceholder(items, placeholder, placeholderValue)
            .forEach((item) => select.appendChild(option(item, selected)));
        if (selected !== undefined && selected !== null && selected !== '') {
            select.value = String(selected);
        }
    }

    async function cities() {
        if (!cache.cities) cache.cities = await global.SanaiApi.get('/api/cities');
        return cache.cities;
    }

    async function professions() {
        if (!cache.professions) cache.professions = await global.SanaiApi.get('/api/professions');
        return cache.professions;
    }

    async function districts(cityId) {
        if (cityId === undefined || cityId === null || cityId === '') return [];
        const key = String(cityId);
        if (!cache.districts.has(key)) {
            cache.districts.set(key, await global.SanaiApi.get(`/api/cities/${key}/districts`));
        }
        return cache.districts.get(key);
    }

    async function fillCities(select, selected, placeholder) {
        fill(select, await cities(), selected, placeholder, placeholder === undefined ? undefined : '');
    }

    async function fillProfessions(select, selected, placeholder) {
        fill(select, await professions(), selected, placeholder, placeholder === undefined ? undefined : '');
    }

    async function fillDistricts(select, cityId, selected, placeholder) {
        if (!select) return;
        if (!cityId) {
            select.innerHTML = '';
            select.disabled = true;
            if (placeholder !== undefined) {
                select.appendChild(option({ id: '', name: placeholder }));
            }
            return;
        }
        const items = await districts(cityId);
        select.disabled = false;
        fill(select, items, selected, placeholder, placeholder === undefined ? undefined : '');
    }

    // Wire "when the city changes, reload districts" on a pair of selects.
    function bindCityDistrict(citySelect, districtSelect, placeholder) {
        if (!citySelect || !districtSelect) return;
        citySelect.addEventListener('change', () => {
            fillDistricts(districtSelect, citySelect.value, undefined, placeholder);
        });
    }

    global.SanaiLookups = {
        cities, professions, districts,
        fillCities, fillProfessions, fillDistricts,
        bindCityDistrict
    };
})(window);
