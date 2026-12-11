/*
 * Sanai3y admin worker verification.
 * Lists pending workers from GET /api/admin/workers/pending, shows their uploaded ID
 * photo and selfie, then approves (POST .../approve) or rejects with a reason
 * (POST .../reject). Documents are fetched as authenticated blobs because the
 * endpoint requires the admin token.
 */
(function (global) {
    'use strict';

    const { $, el, clear, formatNumber, label, setBusy, errorMessage, alert, toast, emptyState } = global.SanaiUi;

    let page = 1;
    const pageSize = 10;

    // ---------------------------------------------------------- documents

    async function loadDocument(workerId, type, img) {
        try {
            const response = await fetch(`/api/admin/workers/${workerId}/documents/${type}`, {
                headers: { Authorization: `Bearer ${global.SanaiApi.getToken()}` }
            });
            if (!response.ok) throw new Error('document');
            const blob = await response.blob();
            img.src = URL.createObjectURL(blob);
            img.classList.remove('is-hidden');
            img.nextElementSibling?.classList.add('is-hidden');
        } catch {
            const status = img.nextElementSibling;
            if (status) status.textContent = 'تعذر تحميل المستند.';
        }
    }

    function documentSlot(worker, type, title, icon) {
        const has = type === 'id' ? worker.hasIdPhoto : worker.hasSelfie;
        const wrap = el('div', { class: 'doc-slot' },
            el('span', { class: 'doc-slot-title' }, el('span', { 'aria-hidden': 'true' }, icon), ' ', title)
        );
        if (!has) {
            wrap.appendChild(el('div', { class: 'doc-missing small muted' }, 'لم يرفع الفني هذا المستند.'));
            return wrap;
        }
        const img = el('img', { class: 'doc-img is-hidden', alt: title });
        const loading = el('div', { class: 'doc-loading small muted' }, 'جارٍ تحميل المستند…');
        const box = el('div', { class: 'doc-box' }, img, loading);
        wrap.appendChild(box);
        loadDocument(worker.userId, type, img);
        return wrap;
    }

    // ------------------------------------------------------------ review

    function openReview(worker) {
        $('#worker-modal-title').textContent = `مراجعة وثائق: ${worker.fullName}`;
        const body = $('#worker-modal-body');
        clear(body);

        const reason = el('textarea', { class: 'textarea', rows: '3', maxlength: '300', placeholder: 'اكتب سبب الرفض ليصل للفني (مطلوب عند الرفض).' });
        const error = el('div', { class: 'alert alert-error', hidden: true });

        body.appendChild(el('div', { class: 'worker-facts' },
            fact('الاسم', worker.fullName),
            fact('البريد', worker.email, 'ltr'),
            fact('الهاتف', worker.phoneNumber || '—', 'ltr'),
            fact('المحافظة', label(worker.cityName)),
            fact('التخصصات', (worker.professions || []).map(label).join('، ') || '—'),
            fact('المناطق', (worker.districts || []).map(label).join('، ') || '—'),
            fact('سنوات الخبرة', `${formatNumber(worker.experienceYears)} سنة`)
        ));

        if (worker.bio) body.appendChild(el('p', { class: 'panel-soft small mt-2' }, worker.bio));

        body.appendChild(el('div', { class: 'doc-grid' },
            documentSlot(worker, 'id', 'بطاقة الرقم القومي', '🪪'),
            documentSlot(worker, 'selfie', 'صورة سيلفي مع البطاقة', '🤳')
        ));

        body.appendChild(el('div', { class: 'field' }, el('label', { class: 'field-label' }, 'سبب الرفض'), reason));
        body.appendChild(error);

        const approve = el('button', { class: 'btn btn-primary', type: 'button' }, '✓ موافقة واعتماد الحساب');
        approve.addEventListener('click', async () => {
            error.hidden = true;
            setBusy(approve, true, 'جارٍ الاعتماد…');
            try {
                await global.SanaiApi.post(`/api/admin/workers/${worker.userId}/approve`);
                toast('تم اعتماد الفني بنجاح.', 'success');
                closeReview();
                load();
            } catch (err) {
                setBusy(approve, false);
                error.hidden = false;
                error.textContent = errorMessage(err);
            }
        });

        const reject = el('button', { class: 'btn btn-danger', type: 'button' }, '✕ تأكيد الرفض');
        reject.addEventListener('click', async () => {
            error.hidden = true;
            const text = reason.value.trim();
            if (!text) { error.hidden = false; error.textContent = 'اكتب سبب الرفض قبل التأكيد.'; return; }
            setBusy(reject, true, 'جارٍ الرفض…');
            try {
                await global.SanaiApi.post(`/api/admin/workers/${worker.userId}/reject`, { reason: text });
                toast('تم رفض طلب التوثيق.', 'info');
                closeReview();
                load();
            } catch (err) {
                setBusy(reject, false);
                error.hidden = false;
                error.textContent = errorMessage(err);
            }
        });

        body.appendChild(el('div', { class: 'admin-modal-actions' },
            approve, reject,
            el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeReview }, 'إغلاق')
        ));

        $('#worker-modal').hidden = false;
    }

    function fact(name, value, dir) {
        return el('div', { class: 'worker-fact' },
            el('span', { class: 'muted tiny' }, name),
            el('strong', dir ? { dir } : null, value)
        );
    }

    function closeReview() {
        $('#worker-modal').hidden = true;
        $('#worker-modal-body').querySelectorAll('img').forEach((img) => {
            if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
        });
    }

    // -------------------------------------------------------------- list

    function workerCard(worker) {
        return el('article', { class: 'card worker-review-card' },
            el('div', { class: 'wrc-main' },
                el('div', { class: 'chat-peer-id' },
                    global.SanaiUi.avatar(worker.fullName, null, 'avatar-lg'),
                    el('div', { class: 'wrc-text' },
                        el('strong', null, worker.fullName),
                        el('span', { class: 'muted tiny', dir: 'ltr' }, worker.email)
                    )
                ),
                el('div', { class: 'wrc-facts' },
                    el('span', { class: 'chip' }, `📍 ${label(worker.cityName)}`),
                    el('span', { class: 'chip' }, `🛠️ ${(worker.professions || []).map(label).join('، ')}`),
                    el('span', { class: 'chip' }, `📅 ${formatNumber(worker.experienceYears)} سنة خبرة`)
                ),
                el('div', { class: 'wrc-docs' },
                    docChip('بطاقة', worker.hasIdPhoto),
                    docChip('سيلفي', worker.hasSelfie)
                )
            ),
            el('button', {
                class: 'btn btn-primary btn-sm', type: 'button',
                onclick: () => openReview(worker)
            }, 'مراجعة الوثائق ←')
        );
    }

    function docChip(name, has) {
        return el('span', { class: 'pill tiny ' + (has ? 'pill-completed' : 'pill-rejected') },
            `${has ? '✓' : '✕'} ${name}`);
    }

    function paintPager(result) {
        const pager = $('#pending-pager');
        clear(pager);
        if (!result || result.totalPages <= 1) {
            pager.hidden = true;
            return;
        }
        pager.hidden = false;
        pager.appendChild(el('button', {
            class: 'btn btn-ghost btn-sm', type: 'button',
            disabled: !result.hasPreviousPage,
            onclick: () => { page = Math.max(1, page - 1); load(); }
        }, 'السابق ←'));
        pager.appendChild(el('span', { class: 'muted small' }, `صفحة ${formatNumber(result.page)} من ${formatNumber(result.totalPages)}`));
        pager.appendChild(el('button', {
            class: 'btn btn-ghost btn-sm', type: 'button',
            disabled: !result.hasNextPage,
            onclick: () => { page += 1; load(); }
        }, '→ التالي'));
    }

    async function load() {
        const box = $('#workers-error');
        box.hidden = true;
        try {
            const result = await global.SanaiApi.get(`/api/admin/workers/pending?page=${page}&pageSize=${pageSize}`);
            const items = (result && result.items) || [];

            $('#pending-count').textContent = `${formatNumber(result?.totalCount || 0)} بانتظار المراجعة`;

            const list = $('#pending-list');
            clear(list);
            if (!items.length) {
                $('#pending-empty').classList.remove('is-hidden');
                paintPager(null);
                return;
            }
            $('#pending-empty').classList.add('is-hidden');
            items.forEach((worker) => list.appendChild(workerCard(worker)));
            paintPager(result);
        } catch (error) {
            box.hidden = false;
            box.textContent = errorMessage(error);
        }
    }

    function init() {
        if (!$('#pending-list')) return;
        document.addEventListener('click', (event) => {
            if (event.target.matches('[data-close-worker-modal]')) closeReview();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !$('#worker-modal').hidden) closeReview();
        });
        load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
