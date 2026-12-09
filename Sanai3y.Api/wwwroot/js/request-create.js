/*
 * Sanai3y post-request form.
 * Validates the description length and photo limits client-side, then submits the
 * multipart payload to POST /api/requests and redirects to the new request page.
 */
(function (global) {
    'use strict';

    const { $, el, clear, setBusy, alert, errorMessage, toast } = global.SanaiUi;

    const MAX_PHOTOS = 3;
    const MAX_BYTES = 5 * 1024 * 1024;
    const MIN_DESC = 20;
    const MAX_DESC = 1000;

    let photos = [];

    function renderPreviews() {
        const wrap = $('#photo-previews');
        clear(wrap);

        photos.forEach((file, index) => {
            const url = URL.createObjectURL(file);
            const figure = el('figure', { class: 'photo-thumb' },
                el('img', { src: url, alt: file.name, onload: () => URL.revokeObjectURL(url) }),
                el('button', {
                    type: 'button', class: 'photo-remove', 'aria-label': 'حذف الصورة',
                    onclick: () => { photos.splice(index, 1); renderPreviews(); }
                }, '✕')
            );
            wrap.appendChild(figure);
        });

        if (photos.length < MAX_PHOTOS) {
            const add = el('label', { class: 'photo-add', for: 'req-photos' },
                el('span', { 'aria-hidden': 'true' }, '+'),
                el('span', { class: 'tiny' }, 'إضافة صورة')
            );
            wrap.appendChild(add);
        }
    }

    function addPhotos(fileList) {
        const incoming = Array.prototype.slice.call(fileList || []);
        for (const file of incoming) {
            if (photos.length >= MAX_PHOTOS) {
                toast('يمكنك إرفاق 3 صور كحد أقصى.', 'error');
                break;
            }
            if (!/^image\/(jpeg|png)$/i.test(file.type)) {
                toast(`الصيغة غير مدعومة: ${file.name}`, 'error');
                continue;
            }
            if (file.size > MAX_BYTES) {
                toast(`الصورة أكبر من 5 ميجابايت: ${file.name}`, 'error');
                continue;
            }
            photos.push(file);
        }
        renderPreviews();
    }

    function updateCount() {
        const length = $('#req-description').value.length;
        const counter = $('#desc-count');
        counter.textContent = String(length);
        counter.classList.toggle('danger', length < MIN_DESC && length > 0);
    }

    function syncDescriptionState() {
        const area = $('#req-description');
        const invalid = area.value.trim().length < MIN_DESC;
        area.classList.toggle('is-invalid', invalid && area.value.length > 0);
    }

    async function submit(event) {
        event.preventDefault();
        const box = $('#create-error');
        alert(box, '');

        const professionId = $('#req-profession').value;
        const cityId = $('#req-city').value;
        const districtId = $('#req-district').value;
        const description = $('#req-description').value.trim();

        if (!professionId) { alert(box, 'اختر التخصص المطلوب.'); return; }
        if (!cityId) { alert(box, 'اختر المحافظة.'); return; }
        if (!districtId) { alert(box, 'اختر الحي أو المنطقة.'); return; }
        if (description.length < MIN_DESC) { alert(box, `اكتب وصفًا لا يقل عن ${MIN_DESC} حرفًا.`); return; }
        if (description.length > MAX_DESC) { alert(box, `الوصف أكبر من ${MAX_DESC} حرف.`); return; }

        const data = new FormData();
        data.append('ProfessionId', professionId);
        data.append('DistrictId', districtId);
        data.append('Description', description);
        photos.forEach((file) => data.append('Photos', file, file.name));

        const button = $('#create-submit');
        setBusy(button, true, 'جارٍ النشر…');
        try {
            const result = await global.SanaiApi.postForm('/api/requests', data);
            toast('تم نشر طلبك بنجاح. ستبدأ عروض الأسعار بالوصول.', 'success');
            global.setTimeout(() => { global.location.href = '/requests/' + result.id; }, 600);
        } catch (error) {
            setBusy(button, false);
            alert(box, localize(error));
        }
    }

    function localize(error) {
        const map = {
            'You can upload up to 3 photos.': 'يمكنك إرفاق 3 صور كحد أقصى.',
            'Invalid profession.': 'التخصص المختار غير متاح.',
            'Invalid district.': 'المنطقة المختارة غير متاحة.'
        };
        const message = errorMessage(error);
        return map[message] || message;
    }

    async function init() {
        const form = $('#create-request-form');
        if (!form) return;

        const city = $('#req-city');
        const district = $('#req-district');

        await Promise.all([
            global.SanaiLookups.fillProfessions($('#req-profession'), null, 'اختر التخصص'),
            global.SanaiLookups.fillCities(city, null, 'اختر المحافظة')
        ]);
        await global.SanaiLookups.fillDistricts(district, null, null, 'اختر المنطقة');

        city.addEventListener('change', () => {
            global.SanaiLookups.fillDistricts(district, city.value, null, 'اختر المنطقة');
        });

        $('#req-description').addEventListener('input', () => {
            updateCount();
            syncDescriptionState();
        });

        $('#req-photos').addEventListener('change', (e) => {
            addPhotos(e.target.files);
            e.target.value = '';
        });

        form.addEventListener('submit', submit);
        updateCount();
        renderPreviews();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
