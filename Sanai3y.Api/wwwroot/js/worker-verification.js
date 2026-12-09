/*
 * Sanai3y worker verification.
 * Shows the current verification state and, when allowed, uploads the ID photo and
 * selfie as multipart data to POST /api/workers/me/verification.
 */
(function (global) {
    'use strict';

    const { $, el, clear, setBusy, alert, errorMessage, toast, label } = global.SanaiUi;

    const MAX_BYTES = 5 * 1024 * 1024;

    function stateCard(status, reason) {
        const map = {
            NotSubmitted: {
                title: 'لم تُرسل مستنداتك بعد',
                text: 'ارفع صورة بطاقة الرقم القومي وصورة سيلفي واضحة لبدء عملية التوثيق.',
                cls: 'alert-info'
            },
            Pending: {
                title: 'مستنداتك قيد المراجعة',
                text: 'استلمنا مستنداتك وجارٍ مراجعتها من الفريق. سنُخطرك فور اعتماد الحساب.',
                cls: 'alert-warn'
            },
            Approved: {
                title: 'حسابك موثّق ومعتمد',
                text: 'تمت الموافقة على مستنداتك. يمكنك الآن استقبال طلبات العمل والتقديم على العروض.',
                cls: 'alert-success'
            },
            Rejected: {
                title: 'تم رفض المستندات',
                text: reason ? `سبب الرفض: ${reason}` : 'يرجى إعادة إرسال صور واضحة.',
                cls: 'alert-error'
            }
        };
        const info = map[status] || map.NotSubmitted;

        const wrap = el('div', { class: 'card card-lg stack', style: 'max-width:640px;margin-inline:auto;' },
            el('div', { class: `alert ${info.cls}`, style: 'margin:0;' }, el('div', null,
                el('strong', { style: 'display:block;margin-bottom:.2rem;' }, info.title),
                el('span', null, info.text)
            )),
            el('a', { class: 'btn btn-primary', href: '/worker/profile' }, 'العودة إلى ملفي الشخصي')
        );
        return wrap;
    }

    function paintStatus(status) {
        const chip = $('#verification-status');
        chip.className = 'pill ' + (status === 'Approved' ? 'pill-completed'
            : status === 'Pending' ? 'pill-pending'
                : status === 'Rejected' ? 'pill-rejected' : 'pill-muted');
        chip.textContent = global.SanaiUi.statusLabel(status);
    }

    function showPreview(inputId, file) {
        const drop = document.querySelector(`[data-preview="${inputId}"]`);
        if (!drop) return;
        clear(drop);
        const url = URL.createObjectURL(file);
        drop.classList.add('has-preview');
        drop.appendChild(el('img', { src: url, alt: 'معاينة المستند', onload: () => URL.revokeObjectURL(url) }));
        drop.appendChild(el('span', { class: 'preview-hint small' }, file.name));
    }

    function validateFile(input, fieldName) {
        const file = input.files[0];
        if (!file) return null;
        if (!/^image\/(jpeg|png)$/i.test(file.type)) throw new Error(`${fieldName}: الصيغة غير مدعومة (JPG أو PNG فقط).`);
        if (file.size > MAX_BYTES) throw new Error(`${fieldName}: الحجم أكبر من 5 ميجابايت.`);
        return file;
    }

    async function submit() {
        alert($('#verification-error'), '');
        alert($('#verification-success'), '');

        let idPhoto;
        let selfie;
        try {
            idPhoto = validateFile($('#id-photo'), 'صورة البطاقة');
            selfie = validateFile($('#selfie'), 'صورة السيلفي');
        } catch (error) {
            alert($('#verification-error'), error.message);
            return;
        }

        if (!idPhoto || !selfie) {
            alert($('#verification-error'), 'يرجى رفع صورة البطاقة وصورة السيلفي معًا.');
            return;
        }

        const data = new FormData();
        data.append('IdPhoto', idPhoto, idPhoto.name);
        data.append('Selfie', selfie, selfie.name);

        const button = $('#verification-submit');
        setBusy(button, true, 'جارٍ الإرسال…');
        try {
            await global.SanaiApi.postForm('/api/workers/me/verification', data);
            toast('تم إرسال مستنداتك للمراجعة.', 'success');
            await load();
        } catch (error) {
            setBusy(button, false);
            alert($('#verification-error'), errorMessage(error));
        }
    }

    function wireUploads() {
        ['#id-photo', '#selfie'].forEach((selector) => {
            const input = $(selector);
            input.addEventListener('change', () => {
                const file = input.files[0];
                if (file) showPreview(input.id, file);
            });
        });
        $('#verification-submit').addEventListener('click', submit);
    }

    async function load() {
        const holder = $('#verification-state');
        try {
            const profile = await global.SanaiApi.get('/api/workers/me');
            paintStatus(profile.verificationStatus);

            const canSubmit = profile.verificationStatus === 'NotSubmitted' || profile.verificationStatus === 'Rejected';
            if (canSubmit) {
                holder.hidden = true;
                $('#verification-form-wrap').hidden = false;
                if (profile.verificationStatus === 'Rejected' && profile.rejectReason) {
                    alert($('#verification-error'), `تم رفض المستندات السابقة. السبب: ${profile.rejectReason}`, 'warn');
                }
            } else {
                clear(holder);
                holder.appendChild(stateCard(profile.verificationStatus, profile.rejectReason));
                holder.hidden = false;
                $('#verification-form-wrap').hidden = true;
            }
        } catch (error) {
            holder.hidden = false;
            clear(holder).appendChild(stateCard('NotSubmitted', null));
            alert($('#verification-error'), errorMessage(error));
        }
    }

    function init() {
        if (!$('#verification-state')) return;
        wireUploads();
        load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
