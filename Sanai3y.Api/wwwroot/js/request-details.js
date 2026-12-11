/*
 * Sanai3y request details.
 * One page for two roles: the customer sees every quote and can accept, cancel,
 * complete and review; a worker sees their own quote and can submit, edit, withdraw
 * and chat. Both panels are driven by the same GET /api/requests/{id} response.
 */
(function (global) {
    'use strict';

    const {
        $, el, clear, formatMoney, formatNumber, formatDate, formatDateTime, timeAgo, countdown,
        statusBadge, statusLabel, label, stars, avatar, toast, setBusy, errorMessage, resolveImage,
        starPicker, emptyState
    } = global.SanaiUi;

    const QUOTE_STATUS = { Pending: 'قيد الانتظار', Accepted: 'مقبول', Rejected: 'مرفوض', Withdrawn: 'مسحوب' };

    let state = {
        id: Number(($('#request-details') || {}).dataset ? $('#request-details').dataset.requestId : 0),
        request: null,
        role: null,
        userId: null
    };

    function isCustomer() { return state.role === 'Customer'; }
    function isWorker() { return state.role === 'Worker'; }

    // --------------------------------------------------------------- load

    async function load() {
        const user = global.SanaiSession.current();
        state.role = user ? user.role : null;
        state.userId = user ? user.userId : null;

        try {
            state.request = await global.SanaiApi.get(`/api/requests/${state.id}`);
            $('#details-loading').hidden = true;
            $('#details-content').hidden = false;
            render();
        } catch (error) {
            $('#details-loading').hidden = true;
            const box = $('#details-error');
            box.hidden = false;
            box.textContent = error.status === 400 && /not allowed/i.test(error.message)
                ? 'ليس لديك صلاحية لعرض هذا الطلب.'
                : errorMessage(error);
        }
    }

    // ------------------------------------------------------------- header

    function renderHeader(r) {
        clear($('#details-status')).appendChild(statusBadge(r.status));
        $('#details-title').textContent = r.description.split('\n')[0].slice(0, 90);
        $('#details-id').textContent = `طلب #${r.id}`;
        $('#details-created').textContent = formatDate(r.createdAt);

        const banner = $('#details-banner');
        clear(banner);
        banner.hidden = false;
        if (r.status === 'Open') {
            banner.className = 'details-banner banner-open';
            banner.appendChild(el('span', { class: 'banner-ico', 'aria-hidden': 'true' }, '⏱️'));
            banner.appendChild(el('div', { class: 'banner-body' },
                el('strong', null, 'ينتهي استقبال العروض بعد'),
                el('span', { class: 'small muted' }, `${countdown(r.expiresAt)} — يغلق الطلب تلقائيًا بعد 7 أيام من النشر.`)
            ));
            banner.appendChild(el('span', { class: 'banner-count pill pill-pending' }, countdown(r.expiresAt)));
        } else if (r.status === 'Agreed') {
            banner.className = 'details-banner banner-agreed';
            banner.appendChild(el('span', { class: 'banner-ico', 'aria-hidden': 'true' }, '✅'));
            banner.appendChild(el('div', { class: 'banner-body' },
                el('strong', null, 'تم الاتفاق على عرض'),
                el('span', { class: 'small muted' }, r.workerName ? `الفني: ${r.workerName}` : '')
            ));
        } else if (r.status === 'Completed') {
            banner.className = 'details-banner banner-done';
            banner.appendChild(el('span', { class: 'banner-ico', 'aria-hidden': 'true' }, '🎉'));
            banner.appendChild(el('div', { class: 'banner-body' },
                el('strong', null, 'اكتمل الطلب'),
                el('span', { class: 'small muted' }, r.completedAt ? `اكتمل في ${formatDate(r.completedAt)}` : '')
            ));
        } else {
            banner.className = 'details-banner banner-closed';
            const reason = r.cancelReason ? ` — ${r.cancelReason}` : '';
            banner.appendChild(el('span', { class: 'banner-ico', 'aria-hidden': 'true' }, '⛔'));
            banner.appendChild(el('div', { class: 'banner-body' },
                el('strong', null, statusLabel(r.status)),
                el('span', { class: 'small muted' }, `هذا الطلب لم يعد مفتوحًا${reason}`)
            ));
        }
    }

    function infoTile(icon, title, value, sub) {
        return el('div', { class: 'info-tile' },
            el('span', { class: 'info-ico', 'aria-hidden': 'true' }, icon),
            el('div', null,
                el('span', { class: 'info-label' }, title),
                el('strong', { class: 'info-value' }, value),
                sub ? el('span', { class: 'info-sub muted tiny' }, sub) : null
            )
        );
    }

    function renderInfo(r) {
        const grid = $('#info-grid');
        clear(grid);
        grid.appendChild(infoTile('🛠️', 'التخصص المطلوب', label(r.professionName)));
        grid.appendChild(infoTile('📍', 'المنطقة', label(r.districtName)));
        grid.appendChild(infoTile('📅', 'تاريخ النشر', formatDate(r.createdAt), timeAgo(r.createdAt)));
        grid.appendChild(infoTile('👤', 'العميل', r.customerName, r.customerPhone || ''));
        if (r.workerName) grid.appendChild(infoTile('🔧', 'الحرفي المتفق عليه', r.workerName, r.acceptedWorkerPhone || ''));
        if (r.status === 'Agreed' || r.status === 'Completed') {
            grid.appendChild(infoTile('⏳', 'مهلة العروض', 'مغلقة', 'تم الاتفاق'));
        } else {
            grid.appendChild(infoTile('⏳', 'ينتهي الطلب', formatDate(r.expiresAt), countdown(r.expiresAt)));
        }

        $('#details-description').textContent = r.description;

        const strip = $('#details-photos');
        clear(strip);
        (r.photoUrls || []).forEach((url) => {
            strip.appendChild(el('a', {
                class: 'photo-item', href: resolveImage(url), target: '_blank', rel: 'noopener'
            }, el('img', { src: resolveImage(url), alt: 'صورة مرفقة للطلب', loading: 'lazy' })));
        });
        strip.hidden = !(r.photoUrls || []).length;
    }

    // ------------------------------------------------------------- quotes

    function quoteCard(quote, r) {
        const quoteStatus = global.SanaiUi.normalizeStatus(quote.status, 'quote');
        const isAccepted = quoteStatus === 'Accepted';
        const isPending = quoteStatus === 'Pending';
        const card = el('article', { class: 'quote-card card' + (isAccepted ? ' is-accepted' : '') });

        const head = el('div', { class: 'quote-head' },
            el('div', { class: 'quote-person' },
                avatar(quote.workerName, null, 'avatar-round'),
                el('div', null,
                    el('a', { class: 'strong', href: `/workers/${quote.workerId}` }, quote.workerName),
                    el('div', { class: 'quote-rating small muted' },
                        stars(quote.workerAvgRating),
                        ` ${(Number(quote.workerAvgRating) || 0).toFixed(1)} (${formatNumber(quote.workerRatingCount)} تقييم) · ${formatNumber(quote.workerCompletedJobs)} مهمة`)
                )
            ),
            el('span', { class: 'pill ' + (isAccepted ? 'pill-completed' : isPending ? 'pill-open' : 'pill-muted') },
                QUOTE_STATUS[quoteStatus] || quoteStatus),
            quote.isMine ? el('span', { class: 'pill pill-mint' }, 'عرضك') : null
        );

        const body = el('div', { class: 'quote-body' },
            el('div', { class: 'quote-summary' },
                el('div', { class: 'quote-figure' },
                    el('span', { class: 'muted tiny' }, 'السعر'),
                    el('strong', { class: 'money' }, formatMoney(quote.price), el('span', { class: 'cur' }, ' ج.م'))
                ),
                el('div', { class: 'quote-figure' },
                    el('span', { class: 'muted tiny' }, 'المدة'),
                    el('strong', null, `${formatNumber(quote.durationDays)} يوم`)
                )
            ),
            quote.note ? el('p', { class: 'quote-note' }, quote.note) : null
        );

        const actions = el('div', { class: 'quote-actions' });
        if (isCustomer() && r.status === 'Open' && isPending) {
            actions.appendChild(el('button', {
                class: 'btn btn-primary btn-sm', type: 'button',
                onclick: (e) => acceptQuote(quote, e.currentTarget)
            }, 'قبول العرض'));
        }
        if (isCustomer() && quoteStatus !== 'Withdrawn') {
            actions.appendChild(el('button', {
                class: 'btn btn-ghost btn-sm', type: 'button',
                onclick: () => startChat(quote.workerId)
            }, '💬 محادثة'));
        }
        if (isWorker() && quote.isMine && isPending && r.status === 'Open') {
            actions.appendChild(el('button', {
                class: 'btn btn-ghost btn-sm', type: 'button',
                onclick: () => editQuote(quote)
            }, 'تعديل العرض'));
            actions.appendChild(el('button', {
                class: 'btn btn-link danger btn-sm', type: 'button',
                onclick: (e) => withdrawQuote(quote, e.currentTarget)
            }, 'سحب العرض'));
        }
        if (isWorker() && quote.isMine && isAccepted && r.status === 'Agreed') {
            actions.appendChild(el('button', {
                class: 'btn btn-ghost btn-sm', type: 'button',
                onclick: () => startChat(quote.workerId)
            }, '💬 محادثة العميل'));
        }

        if (actions.children.length) {
            card.appendChild(head);
            card.appendChild(body);
            card.appendChild(actions);
        } else {
            card.appendChild(head);
            card.appendChild(body);
        }
        return card;
    }

    function renderQuotes(r) {
        const section = $('#quotes-section');
        const list = $('#quotes-list');
        const empty = $('#quotes-empty');
        clear(list);

        const quotes = r.quotes || [];
        $('#quotes-count').textContent = formatNumber(quotes.length);

        // Workers only see their own quote; everyone else sees the full list.
        const visible = isWorker() ? quotes.filter((q) => q.isMine) : quotes;

        if (!visible.length) {
            section.hidden = isWorker() ? true : false;
            empty.classList.remove('is-hidden');
            empty.querySelector('h3').textContent = isWorker() ? '' : 'لا توجد عروض بعد';
            return;
        }
        section.hidden = false;
        empty.classList.add('is-hidden');
        visible.forEach((quote) => list.appendChild(quoteCard(quote, r)));
    }

    // -------------------------------------------------------------- aside

    function renderAside(r) {
        const aside = $('#details-aside');
        clear(aside);

        if (isCustomer()) {
            aside.appendChild(customerSummary(r));
            if (r.status === 'Agreed' || r.status === 'Completed') aside.appendChild(contactCard(r));
            if (r.status === 'Open') aside.appendChild(customerTips());
        } else if (isWorker()) {
            aside.appendChild(workerQuotePanel(r));
            aside.appendChild(workerTips(r));
        }
    }

    function customerSummary(r) {
        const quotes = r.quotes || [];
        const pending = quotes.filter((q) => q.status === 'Pending');
        const prices = quotes.map((q) => Number(q.price)).filter((n) => n > 0);
        const lowest = prices.length ? Math.min.apply(null, prices) : null;
        const highest = prices.length ? Math.max.apply(null, prices) : null;
        const average = prices.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : null;

        const card = el('section', { class: 'card' }, el('h3', { class: 'card-title' }, 'ملخص العروض'));
        if (!quotes.length) {
            card.appendChild(el('p', { class: 'muted small mb-0', id: 'summary-empty' }, 'لم تصل عروض بعد. سيتم إشعارك فور وصول أول عرض.'));
            return card;
        }

        const rows = [
            ['أقل عرض سعر', lowest != null ? `${formatMoney(lowest)} ج.م` : '—'],
            ['أعلى عرض سعر', highest != null ? `${formatMoney(highest)} ج.م` : '—'],
            ['متوسط السعر المعروض', average != null ? `${formatMoney(average)} ج.م` : '—'],
            ['العروض المعلقة', formatNumber(pending.length)]
        ];
        const table = el('div', { class: 'summary-rows' });
        rows.forEach(([k, v]) => table.appendChild(el('div', { class: 'summary-row' }, el('span', { class: 'muted small' }, k), el('strong', null, v))));
        card.appendChild(table);

        if (r.status === 'Open') {
            const progress = el('div', { class: 'progress mint mt-2' }, el('span', { style: `width:${Math.min(100, quotes.length * 20)}%` }));
            card.appendChild(progress);
            card.appendChild(el('p', { class: 'muted tiny mt-1 mb-0' }, `وصل ${formatNumber(quotes.length)} عرض. قارن التقييمات والأسعار قبل الاختيار.`));
        }
        return card;
    }

    function contactCard(r) {
        const card = el('section', { class: 'card panel-mint' }, el('h3', { class: 'card-title' }, 'بيانات التواصل'));
        if (r.customerPhone) {
            card.appendChild(el('div', { class: 'summary-row' }, el('span', { class: 'muted small' }, 'هاتف العميل'), el('strong', { dir: 'ltr' }, r.customerPhone)));
        }
        if (r.acceptedWorkerPhone) {
            card.appendChild(el('div', { class: 'summary-row' }, el('span', { class: 'muted small' }, 'هاتف الحرفي'), el('strong', { dir: 'ltr' }, r.acceptedWorkerPhone)));
        }
        return card;
    }

    function customerTips() {
        return el('section', { class: 'card' },
            el('h3', { class: 'card-title' }, '💡 نصائح قبل الاختيار'),
            el('ul', { class: 'tips-list' },
                el('li', null, el('strong', null, 'قارن التقييمات'), el('span', null, 'راجع عدد المراجعات ودرجة رضا العملاء السابقين.')),
                el('li', null, el('strong', null, 'تحقق من المدة'), el('span', null, 'اختر المدة المناسبة لجدولك.')),
                el('li', null, el('strong', null, 'تواصل قبل القبول'), el('span', null, 'استخدم المحادثة لتوضيح التفاصيل.'))
            )
        );
    }

    function workerQuotePanel(r) {
        const mine = (r.quotes || []).find((q) => q.isMine);
        const mineStatus = mine ? global.SanaiUi.normalizeStatus(mine.status, 'quote') : null;
        const card = el('section', { class: 'card' });
        const canQuote = r.status === 'Open';

        if (mine) {
            card.appendChild(el('h3', { class: 'card-title' }, 'عرضك الحالي'));
            card.appendChild(el('div', { class: 'summary-row' },
                el('span', { class: 'muted small' }, 'السعر'), el('strong', null, `${formatMoney(mine.price)} ج.م`)));
            card.appendChild(el('div', { class: 'summary-row' },
                el('span', { class: 'muted small' }, 'المدة'), el('strong', null, `${formatNumber(mine.durationDays)} يوم`)));
            card.appendChild(el('div', { class: 'summary-row' },
                el('span', { class: 'muted small' }, 'الحالة'), statusBadge(mine.status, 'quote')));

            if (mineStatus === 'Pending' && canQuote) {
                card.appendChild(el('button', {
                    class: 'btn btn-ghost btn-block mt-2', type: 'button', onclick: () => editQuote(mine)
                }, 'تعديل العرض'));
            } else if (mineStatus === 'Accepted') {
                card.appendChild(el('p', { class: 'panel-mint small mt-2 mb-0' }, 'تم قبول عرضك. تواصل مع العميل وابدأ العمل.'));
                card.appendChild(el('button', {
                    class: 'btn btn-primary btn-block mt-2', type: 'button', onclick: () => startChat(mine.workerId)
                }, 'محادثة العميل'));
            } else if (!canQuote) {
                card.appendChild(el('p', { class: 'muted small mt-2 mb-0' }, 'أُغلق هذا الطلب ولم يعد قابلًا للتعديل.'));
            }
            return card;
        }

        card.appendChild(el('h3', { class: 'card-title' }, 'تقديم عرضك للعميل'));
        if (!canQuote) {
            card.appendChild(el('p', { class: 'muted small mb-0' }, 'هذا الطلب لم يعد مفتوحًا لاستقبال العروض.'));
            return card;
        }

        card.appendChild(el('p', { class: 'muted small' }, 'قدّم سعرًا واضحًا ومدة تنفيذ وملاحظات تساعد العميل على الاختيار.'));
        card.appendChild(quoteForm(null));
        return card;
    }

    function workerTips(r) {
        return el('section', { class: 'card panel-mint small' },
            el('strong', null, 'نصائح لزيادة فرص قبول عرضك'),
            el('ul', { class: 'tips-list mt-1 mb-0' },
                el('li', null, 'وضّح ما إذا كان السعر يشمل المواد أم لا.'),
                el('li', null, 'حدد المدة الواقعية للتنفيذ بدقة.'),
                el('li', null, 'اكتب ملاحظات مهنية تُظهر خبرتك.')
            )
        );
    }

    // ----------------------------------------------------------- quote form

    function quoteForm(quote) {
        const price = el('input', { class: 'input', type: 'number', min: '1', step: '1', value: quote ? quote.price : '', placeholder: 'مثال: 350' });
        const duration = el('input', { class: 'input', type: 'number', min: '1', max: '365', step: '1', value: quote ? quote.durationDays : '', placeholder: 'مثال: 2' });
        const note = el('textarea', { class: 'textarea', rows: '3', maxlength: '500', placeholder: 'تفاصيل إضافية عن العرض (اختياري)' }, quote ? quote.note : '');
        const error = el('div', { class: 'alert alert-error', hidden: true });
        const submit = el('button', { class: 'btn btn-primary btn-block', type: 'submit' }, quote ? 'حفظ التعديل' : 'إرسال العرض للعميل');

        const form = el('form', { class: 'stack' },
            error,
            el('div', { class: 'field' }, el('label', { class: 'field-label' }, 'قيمة العرض (ج.م)', el('span', { class: 'req' }, ' *')), price),
            el('div', { class: 'field' }, el('label', { class: 'field-label' }, 'المدة (أيام)', el('span', { class: 'req' }, ' *')), duration),
            el('div', { class: 'field' }, el('label', { class: 'field-label' }, 'ملاحظات'), note),
            submit
        );

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            error.hidden = true;

            const payload = {
                price: Number(price.value),
                durationDays: Number(duration.value),
                note: note.value.trim()
            };
            if (!(payload.price >= 1)) { error.hidden = false; error.textContent = 'أدخل سعرًا صحيحًا أكبر من صفر.'; return; }
            if (!(payload.durationDays >= 1 && payload.durationDays <= 365)) { error.hidden = false; error.textContent = 'أدخل مدة بين يوم و365 يومًا.'; return; }

            setBusy(submit, true, 'جارٍ الإرسال…');
            try {
                if (quote) await global.SanaiApi.put(`/api/quotes/${quote.id}`, payload);
                else await global.SanaiApi.post(`/api/requests/${state.id}/quotes`, payload);
                toast(quote ? 'تم تحديث عرضك.' : 'تم إرسال عرضك بنجاح.', 'success');
                await load();
            } catch (err) {
                setBusy(submit, false);
                error.hidden = false;
                error.textContent = errorMessage(err);
            }
        });

        return form;
    }

    // --------------------------------------------------------- actions

    function openModal(title, bodyNode) {
        $('#modal-title').textContent = title;
        const body = $('#modal-body');
        clear(body);
        body.appendChild(bodyNode);
        $('#modal').hidden = false;
    }

    function closeModal() {
        $('#modal').hidden = true;
    }

    function editQuote(quote) {
        openModal('تعديل العرض', quoteForm(quote));
    }

    function acceptQuote(quote, button) {
        const body = el('div', { class: 'stack' },
            el('p', null, `هل أنت متأكد من قبول عرض ${quote.workerName} بسعر ${formatMoney(quote.price)} ج.م؟ سيتم رفض باقي العروض تلقائيًا.`),
            el('div', { class: 'row' },
                el('button', {
                    class: 'btn btn-primary', type: 'button',
                    onclick: async (e) => {
                        setBusy(e.currentTarget, true, 'جارٍ القبول…');
                        try {
                            await global.SanaiApi.post(`/api/quotes/${quote.id}/accept`);
                            toast('تم قبول العرض بنجاح.', 'success');
                            closeModal();
                            await load();
                        } catch (err) {
                            setBusy(e.currentTarget, false);
                            toast(errorMessage(err), 'error');
                        }
                    }
                }, 'نعم، اقبل العرض'),
                el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeModal }, 'إلغاء')
            )
        );
        openModal('تأكيد قبول العرض', body);
    }

    function withdrawQuote(quote, button) {
        const body = el('div', { class: 'stack' },
            el('p', null, 'سحب العرض يمنع العميل من قبوله. هل تريد المتابعة؟'),
            el('div', { class: 'row' },
                el('button', {
                    class: 'btn btn-danger', type: 'button',
                    onclick: async (e) => {
                        setBusy(e.currentTarget, true, 'جارٍ السحب…');
                        try {
                            await global.SanaiApi.post(`/api/quotes/${quote.id}/withdraw`);
                            toast('تم سحب العرض.', 'info');
                            closeModal();
                            await load();
                        } catch (err) {
                            setBusy(e.currentTarget, false);
                            toast(errorMessage(err), 'error');
                        }
                    }
                }, 'نعم، اسحب العرض'),
                el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeModal }, 'إلغاء')
            )
        );
        openModal('تأكيد سحب العرض', body);
    }

    async function startChat(workerId) {
        try {
            const result = await global.SanaiApi.post(`/api/requests/${state.id}/chat`, workerId ? { workerId } : {});
            global.location.href = `/chats/${result.conversationId}?request=${state.id}`;
        } catch (err) {
            toast(errorMessage(err), 'error');
        }
    }

    function cancelRequest() {
        const reason = el('textarea', { class: 'textarea', rows: '3', maxlength: '300', placeholder: 'سبب الإلغاء (اختياري)' });
        const body = el('div', { class: 'stack' },
            el('p', null, 'سيتم إلغاء الطلب وإغلاقه، ولن يُقبل أي عرض بعد ذلك.'),
            el('div', { class: 'field' }, el('label', { class: 'field-label' }, 'سبب الإلغاء'), reason),
            el('div', { class: 'row' },
                el('button', {
                    class: 'btn btn-danger', type: 'button',
                    onclick: async (e) => {
                        setBusy(e.currentTarget, true, 'جارٍ الإلغاء…');
                        try {
                            await global.SanaiApi.post(`/api/requests/${state.id}/cancel`, { reason: reason.value.trim() });
                            toast('تم إلغاء الطلب.', 'info');
                            closeModal();
                            await load();
                        } catch (err) {
                            setBusy(e.currentTarget, false);
                            toast(errorMessage(err), 'error');
                        }
                    }
                }, 'تأكيد الإلغاء'),
                el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeModal }, 'تراجع')
            )
        );
        openModal('إلغاء الطلب', body);
    }

    function completeRequest() {
        const body = el('div', { class: 'stack' },
            el('p', null, 'هل تم إنجاز العمل على أكمل وجه؟ سيُغلق الطلب ويصبح الحرفي جاهزًا لتقييمك.'),
            el('div', { class: 'row' },
                el('button', {
                    class: 'btn btn-primary', type: 'button',
                    onclick: async (e) => {
                        setBusy(e.currentTarget, true, 'جارٍ الإنهاء…');
                        try {
                            await global.SanaiApi.post(`/api/requests/${state.id}/complete`);
                            toast('تم إكمال الطلب بنجاح.', 'success');
                            closeModal();
                            await load();
                        } catch (err) {
                            setBusy(e.currentTarget, false);
                            toast(errorMessage(err), 'error');
                        }
                    }
                }, 'نعم، اكتمل العمل'),
                el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeModal }, 'ليس بعد')
            )
        );
        openModal('إنهاء الطلب', body);
    }

    // The customer rates the accepted worker once, after the job is completed.
    function renderReview(r) {
        const section = $('#review-section');
        const body = $('#review-body');
        clear(body);

        if (!isCustomer() || r.status !== 'Completed' || r.hasReview) {
            section.hidden = true;
            return;
        }
        section.hidden = false;

        let rating = 0;
        const picker = starPicker(0, (value) => { rating = value; });
        const comment = el('textarea', { class: 'textarea', rows: '3', maxlength: '500', placeholder: 'اكتب رأيك عن جودة الخدمة (اختياري)' });
        const error = el('div', { class: 'alert alert-error', hidden: true });
        const submit = el('button', { class: 'btn btn-primary', type: 'submit' }, 'إرسال التقييم');

        const form = el('form', { class: 'stack' },
            error,
            el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'تقييمك للحرفي'), picker),
            el('div', { class: 'field' }, el('label', { class: 'field-label' }, 'تعليقك'), comment),
            submit
        );

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            error.hidden = true;
            if (!rating) { error.hidden = false; error.textContent = 'اختر عدد النجوم أولًا.'; return; }

            setBusy(submit, true, 'جارٍ الإرسال…');
            try {
                await global.SanaiApi.post(`/api/requests/${state.id}/review`, { stars: rating, comment: comment.value.trim() });
                toast('شكرًا لتقييمك!', 'success');
                await load();
            } catch (err) {
                setBusy(submit, false);
                error.hidden = false;
                error.textContent = errorMessage(err);
            }
        });

        body.appendChild(form);
    }

    function renderActions(r) {
        const aside = $('#details-aside');
        const actions = [];

        if (isCustomer()) {
            if (r.status === 'Open') {
                actions.push(el('button', { class: 'btn btn-light btn-block', type: 'button', onclick: cancelRequest }, 'إلغاء الطلب'));
            }
            if (r.status === 'Agreed') {
                actions.push(el('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: completeRequest }, 'تأكيد اكتمال العمل'));
                actions.push(el('button', { class: 'btn btn-light btn-block', type: 'button', onclick: cancelRequest }, 'إلغاء الاتفاق'));
            }
        }
        if (isWorker() && r.status === 'Agreed') {
            const mine = (r.quotes || []).find((q) => q.isMine && global.SanaiUi.normalizeStatus(q.status, 'quote') === 'Accepted');
            if (mine) actions.push(el('button', { class: 'btn btn-light btn-block', type: 'button', onclick: () => startChat(mine.workerId) }, 'محادثة العميل'));
        }

        if (!actions.length) return;
        const card = el('section', { class: 'card' }, el('h3', { class: 'card-title' }, 'إجراءات'), el('div', { class: 'stack' }, actions));
        aside.appendChild(card);
    }

    // -------------------------------------------------------------- render

    function render() {
        const r = state.request;
        renderHeader(r);
        renderInfo(r);
        renderQuotes(r);
        renderAside(r);
        renderReview(r);
        renderActions(r);
    }

    function wireModal() {
        document.addEventListener('click', (event) => {
            if (event.target.matches('[data-close-modal]')) closeModal();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !$('#modal').hidden) closeModal();
        });
    }

    function init() {
        if (!$('#request-details')) return;
        wireModal();
        load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
