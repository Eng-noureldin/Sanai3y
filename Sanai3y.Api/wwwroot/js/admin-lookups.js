/*
 * Sanai3y admin lookups.
 * One page for cities, districts and professions: list, add, rename and toggle the
 * active flag through the /api/admin/lookups endpoints. Districts always belong to
 * the selected city.
 */
(function (global) {
    'use strict';

    const { $, $$, el, clear, label, setBusy, errorMessage, alert, toast } = global.SanaiUi;

    const KINDS = {
        cities: { api: 'cities', title: 'المحافظة', placeholder: 'مثال: الجيزة' },
        districts: { api: 'districts', title: 'المنطقة', placeholder: 'مثال: الشيخ زايد', needsCity: true },
        professions: { api: 'professions', title: 'التخصص', placeholder: 'مثال: حداد' }
    };

    let kind = 'cities';
    let cities = [];
    let rows = [];

    function endpoint(path) {
        return `/api/admin/lookups/${KINDS[kind].api}${path || ''}`;
    }

    // ------------------------------------------------------------- render

    function row(item) {
        const tr = el('tr', { class: item.isActive ? null : 'is-muted' });
        tr.appendChild(el('td', null, el('span', { class: 'strong' }, label(item.name))));

        if (kind === 'districts') {
            tr.appendChild(el('td', { class: 'muted small' }, label(item.cityName)));
        }

        tr.appendChild(el('td', null,
            el('span', { class: 'pill tiny ' + (item.isActive ? 'pill-completed' : 'pill-muted') },
                item.isActive ? 'مفعّل' : 'متوقف')));

        tr.appendChild(el('td', { class: 'cell-actions' },
            el('button', { class: 'btn btn-link btn-sm', type: 'button', onclick: () => openRename(item) }, 'تعديل'),
            el('button', {
                class: 'btn btn-link btn-sm' + (item.isActive ? ' danger' : ''), type: 'button',
                onclick: (e) => toggle(item, e.currentTarget)
            }, item.isActive ? 'إيقاف' : 'تفعيل')
        ));
        return tr;
    }

    function paint() {
        const tbody = $('#lookup-table tbody');
        clear(tbody);

        $('#lookup-parent-head').hidden = kind !== 'districts';
        rows.forEach((item) => tbody.appendChild(row(item)));

        const empty = rows.length === 0;
        $('#lookup-empty').classList.toggle('is-hidden', !empty);
        $('#lookup-table').hidden = empty;
    }

    // --------------------------------------------------------------- load

    async function loadCities() {
        cities = await global.SanaiApi.get('/api/admin/lookups/cities');
        const select = $('#lookup-city');
        clear(select);
        cities.forEach((city) => select.appendChild(el('option', { value: String(city.id) }, label(city.name))));
    }

    async function load() {
        const box = $('#lookups-error');
        box.hidden = true;
        try {
            rows = await global.SanaiApi.get(endpoint());
            paint();
        } catch (error) {
            box.hidden = false;
            box.textContent = errorMessage(error);
        }
    }

    // -------------------------------------------------------------- write

    async function add() {
        const box = $('#lookups-error');
        box.hidden = true;
        const name = $('#lookup-name').value.trim();
        if (name.length < 2) { box.hidden = false; box.textContent = 'أدخل اسمًا لا يقل عن حرفين.'; return; }

        const button = $('#lookup-add-btn');
        setBusy(button, true, '…');
        try {
            const payload = { name };
            if (kind === 'districts') {
                const cityId = Number($('#lookup-city').value);
                if (!cityId) throw new Error('اختر المحافظة أولًا.');
                payload.cityId = cityId;
            }
            await global.SanaiApi.post(endpoint(), payload);
            $('#lookup-name').value = '';
            toast(`تمت إضافة ${KINDS[kind].title}.`, 'success');
            await load();
        } catch (error) {
            box.hidden = false;
            box.textContent = errorMessage(error);
        } finally {
            setBusy(button, false);
        }
    }

    async function toggle(item, button) {
        setBusy(button, true, '…');
        try {
            await global.SanaiApi.post(endpoint(`/${item.id}/active`), { isActive: !item.isActive });
            item.isActive = !item.isActive;
            paint();
            toast(item.isActive ? 'تم تفعيل العنصر.' : 'تم إيقاف العنصر.', 'info');
        } catch (error) {
            setBusy(button, false);
            toast(errorMessage(error), 'error');
        }
    }

    function openRename(item) {
        $('#rename-modal-title').textContent = `تعديل اسم ${KINDS[kind].title}`;
        const body = $('#rename-modal-body');
        clear(body);

        const input = el('input', { class: 'input', type: 'text', value: item.name, maxlength: '100' });
        const error = el('div', { class: 'alert alert-error', hidden: true });

        const save = el('button', { class: 'btn btn-primary', type: 'button' }, 'حفظ التعديل');
        save.addEventListener('click', async () => {
            error.hidden = true;
            const name = input.value.trim();
            if (name.length < 2) { error.hidden = false; error.textContent = 'أدخل اسمًا صحيحًا.'; return; }
            setBusy(save, true, 'جارٍ الحفظ…');
            try {
                await global.SanaiApi.put(endpoint(`/${item.id}`), { name });
                toast('تم تعديل الاسم.', 'success');
                closeRename();
                await load();
            } catch (err) {
                setBusy(save, false);
                error.hidden = false;
                error.textContent = errorMessage(err);
            }
        });

        body.appendChild(el('div', { class: 'stack' },
            el('div', { class: 'field' }, el('label', { class: 'field-label' }, 'الاسم'), input),
            error,
            el('div', { class: 'admin-modal-actions' },
                save,
                el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeRename }, 'إلغاء'))
        ));
        $('#rename-modal').hidden = false;
        input.focus();
    }

    function closeRename() { $('#rename-modal').hidden = true; }

    // ---------------------------------------------------------------- init

    async function switchKind(next) {
        kind = next;
        $$('#lookup-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.kind === kind));
        $('#lookup-city-wrap').hidden = kind !== 'districts';
        $('#lookup-name').placeholder = KINDS[kind].placeholder;
        if (kind === 'districts' && !cities.length) {
            try { await loadCities(); } catch { /* shown by load() */ }
        }
        await load();
    }

    function init() {
        if (!$('#lookup-table')) return;

        $$('#lookup-tabs button').forEach((button) => {
            button.addEventListener('click', () => switchKind(button.dataset.kind));
        });
        $('#lookup-add-btn').addEventListener('click', add);
        $('#lookup-name').addEventListener('keydown', (event) => {
            if (event.key === 'Enter') { event.preventDefault(); add(); }
        });

        document.addEventListener('click', (event) => {
            if (event.target.matches('[data-close-rename-modal]')) closeRename();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !$('#rename-modal').hidden) closeRename();
        });

        switchKind('cities');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
