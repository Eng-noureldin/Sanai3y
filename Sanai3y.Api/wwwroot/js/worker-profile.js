/*
 * Sanai3y worker profile editor.
 * Loads GET /api/workers/me, fills the form, and saves through PUT /api/workers/me.
 * Professions are capped at 3 and districts must belong to the chosen city.
 */
(function (global) {
    'use strict';

    const { $, $$, el, clear, formatNumber, label, setBusy, alert, errorMessage, toast, avatar } = global.SanaiUi;

    const MAX_PROFESSIONS = 3;

    let model = {
        profile: null,
        cities: [],
        professions: []
    };

    const verificationLabels = {
        NotSubmitted: { text: 'لم تُرسل مستنداتك بعد. أكمل التوثيق لتظهر في نتائج البحث.', cls: 'pill-muted' },
        Pending: { text: 'مستنداتك قيد المراجعة من فريق صنايعي.', cls: 'pill-pending' },
        Approved: { text: 'حسابك موثّق ومعتمد ويمكنه استقبال طلبات العمل.', cls: 'pill-completed' },
        Rejected: { text: 'تم رفض مستنداتك. يرجى إعادة إرسال صور واضحة.', cls: 'pill-rejected' }
    };

    function paintVerification(status, reason) {
        const chip = $('#verification-chip');
        const info = verificationLabels[status] || { text: status || '', cls: 'pill-muted' };
        chip.className = 'pill ' + info.cls;
        chip.textContent = global.SanaiUi.statusLabel(status) || info.text.split('.')[0];

        let text = info.text;
        if (status === 'Rejected' && reason) text += ` سبب الرفض: ${reason}`;
        $('#verification-text').textContent = text;
    }

    function paintAvatar(name, photoUrl) {
        const node = $('#profile-avatar');
        clear(node);
        if (photoUrl) node.appendChild(el('img', { src: global.SanaiUi.resolveImage(photoUrl), alt: name }));
        else node.textContent = (name || '?').charAt(0);
    }

    function selectedProfessions() {
        return $$('#profession-chips input:checked').map((i) => Number(i.value));
    }

    function renderProfessionChips(selectedIds) {
        const wrap = $('#profession-chips');
        clear(wrap);
        model.professions.forEach((profession) => {
            const input = el('input', { type: 'checkbox', value: String(profession.id) });
            input.checked = selectedIds.indexOf(profession.id) !== -1;

            const chip = el('label', { class: 'pick' }, input, el('span', null, label(profession.name)));

            input.addEventListener('change', () => {
                if (input.checked && selectedProfessions().length > MAX_PROFESSIONS) {
                    input.checked = false;
                    toast('يمكنك اختيار 3 تخصصات كحد أقصى.', 'error');
                }
            });

            wrap.appendChild(chip);
        });
    }

    async function renderDistrictChips(cityId, selectedIds) {
        const wrap = $('#district-chips');
        clear(wrap);
        if (!cityId) {
            wrap.appendChild(el('p', { class: 'muted small mb-0' }, 'اختر المحافظة أولًا لعرض المناطق.'));
            return;
        }
        const districts = await global.SanaiLookups.districts(cityId);
        if (!districts.length) {
            wrap.appendChild(el('p', { class: 'muted small mb-0' }, 'لا توجد مناطق مسجلة لهذه المحافظة.'));
            return;
        }
        districts.forEach((district) => {
            const input = el('input', { type: 'checkbox', value: String(district.id) });
            input.checked = (selectedIds || []).indexOf(district.id) !== -1;
            wrap.appendChild(el('label', { class: 'pick' }, input, el('span', null, label(district.name))));
        });
    }

    function collect() {
        return {
            fullName: $('#p-fullName').value.trim(),
            bio: $('#p-bio').value.trim(),
            cityId: Number($('#p-city').value),
            districtIds: $$('#district-chips input:checked').map((i) => Number(i.value)),
            professionIds: selectedProfessions(),
            experienceYears: Number($('#p-experience').value) || 0,
            photoUrl: model.profile ? model.profile.photoUrl : null,
            isAvailable: $('#p-available').checked
        };
    }

    function validate(dto) {
        if (dto.fullName.length < 2) return 'أدخل اسمك بالكامل.';
        if (!dto.cityId) return 'اختر المحافظة.';
        if (!dto.districtIds.length) return 'اختر منطقة خدمة واحدة على الأقل.';
        if (!dto.professionIds.length) return 'اختر تخصصًا واحدًا على الأقل.';
        if (dto.professionIds.length > MAX_PROFESSIONS) return 'يمكنك اختيار 3 تخصصات كحد أقصى.';
        if (dto.experienceYears < 0 || dto.experienceYears > 60) return 'سنوات الخبرة يجب أن تكون بين 0 و60.';
        return null;
    }

    async function submit(event) {
        event.preventDefault();
        alert($('#profile-error'), '');
        alert($('#profile-success'), '');

        const dto = collect();
        const problem = validate(dto);
        if (problem) { alert($('#profile-error'), problem); return; }

        const button = $('#profile-submit');
        setBusy(button, true, 'جارٍ الحفظ…');
        try {
            await global.SanaiApi.put('/api/workers/me', dto);
            alert($('#profile-success'), 'تم حفظ التعديلات بنجاح.', 'success');
            toast('تم حفظ ملفك الشخصي.', 'success');
        } catch (error) {
            alert($('#profile-error'), errorMessage(error));
        } finally {
            setBusy(button, false);
        }
    }

    async function init() {
        if (!$('#profile-form')) return;

        try {
            model.profile = await global.SanaiApi.get('/api/workers/me');
        } catch (error) {
            alert($('#profile-error'), errorMessage(error));
            return;
        }

        const profile = model.profile;
        paintAvatar(profile.fullName, profile.photoUrl);
        paintVerification(profile.verificationStatus, profile.rejectReason);

        $('#p-fullName').value = profile.fullName || '';
        $('#p-bio').value = profile.bio || '';
        $('#p-experience').value = profile.experienceYears ?? 0;
        $('#p-available').checked = !!profile.isAvailable;
        $('#bio-count').textContent = String((profile.bio || '').length);

        await Promise.all([
            global.SanaiLookups.fillCities($('#p-city'), profile.cityId, 'اختر المحافظة'),
            global.SanaiLookups.professions().then((list) => { model.professions = list; })
        ]);

        renderProfessionChips(profile.professionIds || []);
        await renderDistrictChips(profile.cityId, profile.districtIds || []);

        $('#p-city').addEventListener('change', (e) => {
            renderDistrictChips(Number(e.target.value), []);
        });

        $('#p-bio').addEventListener('input', (e) => {
            $('#bio-count').textContent = String(e.target.value.length);
        });

        $('#profile-form').addEventListener('submit', submit);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
