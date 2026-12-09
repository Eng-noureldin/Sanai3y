/*
 * Sanai3y admin users.
 * Lists accounts from GET /api/admin/users with search and a role filter applied in the
 * browser, and blocks or unblocks a user through the matching admin endpoint.
 */
(function (global) {
    'use strict';

    const { $, $$, el, clear, formatDate, formatNumber, avatar, statusLabel, setBusy, errorMessage, alert, toast } = global.SanaiUi;

    let page = 1;
    const pageSize = 20;
    let users = [];
    let roleFilter = '';
    let searchTerm = '';

    const roleLabels = { Customer: 'عميل', Worker: 'فني', Admin: 'مدير' };

    function filtered() {
        return users.filter((user) => {
            if (roleFilter && user.role !== roleFilter) return false;
            if (!searchTerm) return true;
            const haystack = `${user.fullName} ${user.email}`.toLowerCase();
            return haystack.indexOf(searchTerm.toLowerCase()) !== -1;
        });
    }

    function rolePill(user) {
        const cls = user.role === 'Admin' ? 'pill-agreed' : user.role === 'Worker' ? 'pill-open' : 'pill-muted';
        return el('span', { class: 'pill ' + cls + ' tiny' }, roleLabels[user.role] || user.role);
    }

    function statusCell(user) {
        if (user.isBlocked) return el('span', { class: 'pill pill-rejected tiny' }, 'محظور');
        if (user.role === 'Worker' && user.verificationStatus) {
            return el('span', { class: 'pill small ' + (user.verificationStatus === 'Approved' ? 'pill-completed' : user.verificationStatus === 'Pending' ? 'pill-pending' : 'pill-muted') }, statusLabel(user.verificationStatus));
        }
        return el('span', { class: 'pill pill-completed tiny' }, 'نشط');
    }

    function row(user) {
        const tr = el('tr', { class: user.isBlocked ? 'is-blocked' : null });
        tr.appendChild(el('td', null,
            el('div', { class: 'table-user' }, avatar(user.fullName, null), el('span', { class: 'strong' }, user.fullName))
        ));
        tr.appendChild(el('td', { dir: 'ltr', class: 'muted small' }, user.email));
        tr.appendChild(el('td', null, rolePill(user)));
        tr.appendChild(el('td', null, statusCell(user)));
        tr.appendChild(el('td', { class: 'muted small' }, formatDate(user.createdAt)));

        const actionCell = el('td', { class: 'cell-actions' });
        if (user.role === 'Admin') {
            actionCell.appendChild(el('span', { class: 'muted tiny' }, '—'));
        } else if (user.isBlocked) {
            actionCell.appendChild(el('button', {
                class: 'btn btn-ghost btn-sm', type: 'button',
                onclick: (e) => unblock(user, e.currentTarget)
            }, 'إلغاء الحظر'));
        } else {
            actionCell.appendChild(el('button', {
                class: 'btn btn-link danger btn-sm', type: 'button',
                onclick: () => openBlock(user)
            }, 'حظر'));
        }
        tr.appendChild(actionCell);
        return tr;
    }

    function paint() {
        const tbody = $('#users-table tbody');
        clear(tbody);
        const rows = filtered();

        $('#users-empty').classList.toggle('is-hidden', rows.length > 0);
        rows.forEach((user) => tbody.appendChild(row(user)));
        $('#users-table').hidden = rows.length === 0;
    }

    // ------------------------------------------------------------- block

    function openBlock(user) {
        $('#block-modal-title').textContent = `حظر ${user.fullName}`;
        const body = $('#block-modal-body');
        clear(body);

        const reason = el('textarea', { class: 'textarea', rows: '3', maxlength: '300', placeholder: 'اكتب سبب الحظر للمرجعية الإدارية (اختياري).' });
        const error = el('div', { class: 'alert alert-error', hidden: true });

        body.appendChild(el('div', { class: 'alert alert-warn' },
            el('p', { class: 'mb-0' }, 'سيتم منع المستخدم من تسجيل الدخول وإرسال الطلبات أو العروض حتى إلغاء الحظر.')));
        body.appendChild(el('div', { class: 'field' }, el('label', { class: 'field-label' }, 'سبب الحظر'), reason));
        body.appendChild(error);

        const confirm = el('button', { class: 'btn btn-danger', type: 'button' }, 'تأكيد الحظر');
        confirm.addEventListener('click', async () => {
            error.hidden = true;
            setBusy(confirm, true, 'جارٍ الحظر…');
            try {
                await global.SanaiApi.post(`/api/admin/users/${user.id}/block`);
                user.isBlocked = true;
                toast('تم حظر المستخدم.', 'info');
                closeBlock();
                paint();
            } catch (err) {
                setBusy(confirm, false);
                error.hidden = false;
                error.textContent = errorMessage(err);
            }
        });

        body.appendChild(el('div', { class: 'admin-modal-actions' },
            confirm,
            el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeBlock }, 'تراجع')
        ));

        $('#block-modal').hidden = false;
    }

    function closeBlock() { $('#block-modal').hidden = true; }

    async function unblock(user, button) {
        setBusy(button, true, '…');
        try {
            await global.SanaiApi.post(`/api/admin/users/${user.id}/unblock`);
            user.isBlocked = false;
            toast('تم إلغاء حظر المستخدم.', 'success');
            paint();
        } catch (err) {
            setBusy(button, false);
            toast(errorMessage(err), 'error');
        }
    }

    // -------------------------------------------------------------- load

    function paintPager(result) {
        const pager = $('#users-pager');
        clear(pager);
        if (!result || result.totalPages <= 1) { pager.hidden = true; return; }
        pager.hidden = false;
        pager.appendChild(el('button', {
            class: 'btn btn-ghost btn-sm', type: 'button', disabled: !result.hasPreviousPage,
            onclick: () => { page = Math.max(1, page - 1); load(); }
        }, 'السابق ←'));
        pager.appendChild(el('span', { class: 'muted small' }, `صفحة ${formatNumber(result.page)} من ${formatNumber(result.totalPages)}`));
        pager.appendChild(el('button', {
            class: 'btn btn-ghost btn-sm', type: 'button', disabled: !result.hasNextPage,
            onclick: () => { page += 1; load(); }
        }, '→ التالي'));
    }

    async function load() {
        const box = $('#users-error');
        box.hidden = true;
        try {
            const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
            if (searchTerm) query.set('search', searchTerm);
            const result = await global.SanaiApi.get(`/api/admin/users?${query}`);
            users = (result && result.items) || [];
            paint();
            paintPager(result);
        } catch (error) {
            box.hidden = false;
            box.textContent = errorMessage(error);
        }
    }

    function init() {
        if (!$('#users-table')) return;

        $('#users-search-form').addEventListener('submit', (event) => {
            event.preventDefault();
            searchTerm = $('#users-search').value.trim();
            page = 1;
            load();
        });

        $$('#role-tabs button').forEach((button) => {
            button.addEventListener('click', () => {
                $$('#role-tabs button').forEach((b) => b.classList.remove('active'));
                button.classList.add('active');
                roleFilter = button.dataset.role;
                paint();
            });
        });

        document.addEventListener('click', (event) => {
            if (event.target.matches('[data-close-block-modal]')) closeBlock();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !$('#block-modal').hidden) closeBlock();
        });

        load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
