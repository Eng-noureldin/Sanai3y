/*
 * Sanai3y UI helpers.
 * Small, dependency-free utilities shared by page scripts: safe DOM building,
 * Arabic date/number formatting, status labels, toasts, and spinners.
 *
 * Rendering user-supplied text always goes through el()/textContent, never innerHTML,
 * so request descriptions and chat messages cannot inject markup.
 */
(function (global) {
    'use strict';

    const locale = 'ar-EG-u-nu-arab';

    // ------------------------------------------------------------- DOM

    // Create an element: el('div', { class: 'card' }, child, 'text')
    function el(tag, attrs, ...children) {
        const node = document.createElement(tag);
        if (attrs) {
            for (const key of Object.keys(attrs)) {
                const value = attrs[key];
                if (value === null || value === undefined || value === false) continue;
                if (key === 'class') node.className = value;
                else if (key === 'dataset') Object.assign(node.dataset, value);
                else if (key === 'html') node.innerHTML = value;          // trusted markup only
                else if (key.startsWith('on') && typeof value === 'function') {
                    node.addEventListener(key.slice(2).toLowerCase(), value);
                } else if (key === 'value') {
                    node.value = value;
                } else {
                    node.setAttribute(key, value === true ? '' : value);
                }
            }
        }
        for (const child of children) {
            if (child === null || child === undefined || child === false) continue;
            if (Array.isArray(child)) { child.forEach((c) => append(node, c)); }
            else append(node, child);
        }
        return node;
    }

    function append(parent, child) {
        if (child === null || child === undefined || child === false) return;
        parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
    }

    function clear(node) {
        while (node && node.firstChild) node.removeChild(node.firstChild);
        return node;
    }

    function $(selector, root) {
        return (root || document).querySelector(selector);
    }

    function $$(selector, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(selector));
    }

    // ------------------------------------------------------- formatting

    const dateFormatter = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
    const dateTimeFormatter = new Intl.DateTimeFormat(locale, {
        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const numberFormatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    const moneyFormatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });

    function parseDate(value) {
        if (!value) return null;
        // The API returns UTC; append Z when the string has no zone so browsers do not
        // treat it as local time.
        const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(value);
        const d = new Date(hasZone ? value : value + 'Z');
        return isNaN(d.getTime()) ? null : d;
    }

    function formatDate(value) {
        const d = parseDate(value);
        return d ? dateFormatter.format(d) : '';
    }

    function formatDateTime(value) {
        const d = parseDate(value);
        return d ? dateTimeFormatter.format(d) : '';
    }

    function formatNumber(value) {
        return numberFormatter.format(Number(value) || 0);
    }

    function formatMoney(value) {
        return moneyFormatter.format(Number(value) || 0);
    }

    function timeAgo(value) {
        const d = parseDate(value);
        if (!d) return '';
        const diff = Math.floor((Date.now() - d.getTime()) / 1000);
        if (diff < 60) return 'الآن';
        if (diff < 3600) return `منذ ${Math.floor(diff / 60)} دقيقة`;
        if (diff < 86400) return `منذ ${Math.floor(diff / 3600)} ساعة`;
        if (diff < 604800) return `منذ ${Math.floor(diff / 86400)} يوم`;
        return formatDate(value);
    }

    function countdown(value) {
        const d = parseDate(value);
        if (!d) return '';
        const ms = d.getTime() - Date.now();
        if (ms <= 0) return 'انتهت المدة';
        const days = Math.floor(ms / 86400000);
        const hours = Math.floor((ms % 86400000) / 3600000);
        if (days >= 1) return `${days} يوم و${hours} ساعة`;
        const minutes = Math.floor((ms % 3600000) / 60000);
        return `${hours} ساعة و${minutes} دقيقة`;
    }

    // ------------------------------------------------------------ labels

    // Seed lookups are stored in English; show Arabic labels while keeping the id.
    const lookupLabels = {
        'Plumbing': 'سباكة',
        'Electrical': 'كهرباء',
        'Carpentry': 'نجارة',
        'AC repair': 'تكييف وتبريد',
        'Painting': 'دهانات',
        'New Cairo': 'القاهرة الجديدة',
        'Nasr City': 'مدينة نصر',
        'First Settlement': 'التجمع الأول',
        'Fifth Settlement': 'التجمع الخامس',
        'El Rehab': 'الرحاب',
        'Madinaty': 'مدينتي'
    };

    function label(name) {
        if (!name) return '';
        return lookupLabels[name] || name;
    }

    function hasArabic(text) {
        return /[\u0600-\u06FF]/.test(text || '');
    }

    // ----------------------------------------------------------- status

    // RequestStatus / QuoteStatus arrive as enum names ("Open", "Agreed", "Pending").
    const statusMeta = {
        Open:       { label: 'مفتوح',        cls: 'pill-open' },
        Agreed:     { label: 'تم الاتفاق',    cls: 'pill-agreed' },
        Completed:  { label: 'مكتمل',        cls: 'pill-completed' },
        Cancelled:  { label: 'ملغي',         cls: 'pill-cancelled' },
        Expired:    { label: 'منتهي',        cls: 'pill-expired' },
        Pending:    { label: 'قيد الانتظار',  cls: 'pill-pending' },
        Accepted:   { label: 'مقبول',        cls: 'pill-completed' },
        Rejected:   { label: 'مرفوض',        cls: 'pill-rejected' },
        Withdrawn:  { label: 'مسحوب',        cls: 'pill-muted' },
        NotSubmitted: { label: 'لم تُرسل',     cls: 'pill-muted' },
        Approved:   { label: 'معتمد',        cls: 'pill-completed' }
    };

    // QuoteStatus / VerificationStatus may arrive as numbers on some endpoints.
    const numericStatus = {
        1: 'Pending', 2: 'Accepted', 3: 'Rejected', 4: 'Withdrawn'
    };

    function normalizeStatus(status, kind) {
        if (typeof status === 'number') {
            if (kind === 'quote') return numericStatus[status] || String(status);
            return String(status);
        }
        return status;
    }

    function statusBadge(status, kind) {
        const key = normalizeStatus(status, kind);
        const meta = statusMeta[key] || { label: key || '—', cls: 'pill-muted' };
        return el('span', { class: `pill ${meta.cls}` }, meta.label);
    }

    function statusLabel(status, kind) {
        const key = normalizeStatus(status, kind);
        return (statusMeta[key] || {}).label || key || '';
    }

    function stars(rating) {
        const value = Number(rating) || 0;
        const rounded = Math.round(value);
        const full = '★★★★★'.slice(0, rounded);
        const empty = '★★★★★'.slice(rounded);
        const wrap = el('span', { class: 'stars', 'aria-label': `${value} من 5` });
        append(wrap, full);
        if (empty) append(wrap, el('span', { class: 'star-off' }, empty));
        return wrap;
    }

    // ------------------------------------------------------------ image

    function resolveImage(url) {
        if (!url) return null;
        if (/^https?:\/\//i.test(url)) return url;
        return url.charAt(0) === '/' ? url : '/' + url;
    }

    // Square avatar with the worker/customer photo or the name's initial.
    function avatar(name, url, extraClass) {
        const cls = 'avatar' + (extraClass ? ' ' + extraClass : '');
        const picture = resolveImage(url);
        if (picture) {
            return el('span', { class: cls }, el('img', { src: picture, alt: name || '', loading: 'lazy' }));
        }
        const initial = (name || '?').trim().charAt(0);
        return el('span', { class: cls, 'aria-hidden': 'true' }, initial);
    }

    // ------------------------------------------------------------ toast

    function toastStack() {
        let stack = document.getElementById('toast-stack');
        if (!stack) {
            stack = el('div', { class: 'toast-stack', id: 'toast-stack', 'aria-live': 'polite' });
            document.body.appendChild(stack);
        }
        return stack;
    }

    function toast(message, kind) {
        const stack = toastStack();
        const node = el('div', { class: `toast ${kind || 'info'}`, role: 'status' }, message);
        stack.appendChild(node);
        setTimeout(() => {
            node.style.transition = 'opacity .25s ease';
            node.style.opacity = '0';
            setTimeout(() => node.remove(), 250);
        }, 3800);
    }

    // ----------------------------------------------------------- busy

    function setBusy(button, busy, busyText) {
        if (!button) return;
        if (busy) {
            if (!button.dataset.label) button.dataset.label = button.innerHTML;
            button.disabled = true;
            button.innerHTML = '';
            append(button, el('span', { class: 'spinner' }));
            if (busyText) append(button, busyText);
        } else {
            button.disabled = false;
            if (button.dataset.label) button.innerHTML = button.dataset.label;
        }
    }

    // ----------------------------------------------------------- alerts

    // Show an error/success line inside a container (an .alert element or a parent to fill).
    function alert(container, message, kind) {
        if (typeof container === 'string') container = $(container);
        if (!container) {
            if (message) toast(message, kind || 'error');
            return;
        }
        container.className = `alert alert-${kind || 'error'}`;
        container.textContent = message || '';
        container.hidden = !message;
    }

    function errorMessage(error) {
        if (!error) return 'حدث خطأ غير متوقع.';
        if (error.message) return error.message;
        return 'حدث خطأ غير متوقع.';
    }

    function emptyState(title, text, action) {
        const box = el('div', { class: 'empty' }, el('h3', null, title));
        if (text) box.appendChild(el('p', null, text));
        if (action) box.appendChild(action);
        return box;
    }

    // Simple star picker input that renders 5 clickable stars.
    function starPicker(value, onChange) {
        let selected = Number(value) || 0;
        const wrap = el('div', { class: 'stars', style: 'font-size:26px;cursor:pointer;' });
        function paint() {
            clear(wrap);
            for (let i = 1; i <= 5; i++) {
                const star = el('span', {
                    class: i <= selected ? '' : 'star-off',
                    role: 'button',
                    tabindex: '0',
                    'aria-label': `${i} من 5`
                }, '★');
                const pick = () => { selected = i; paint(); if (onChange) onChange(selected); };
                star.addEventListener('click', pick);
                star.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
                wrap.appendChild(star);
            }
        }
        paint();
        wrap.getValue = () => selected;
        wrap.setValue = (v) => { selected = Number(v) || 0; paint(); };
        return wrap;
    }

    // First field error from a ProblemDetails validation body, if any.
    function firstFieldError(error, field) {
        const body = error && error.details;
        if (!body || !body.errors) return null;
        for (const key of Object.keys(body.errors)) {
            if (key.toLowerCase() === field.toLowerCase()) {
                const list = body.errors[key];
                return Array.isArray(list) ? list[0] : list;
            }
        }
        return null;
    }

    const Ui = {
        el, clear, $, $$,
        formatDate, formatDateTime, formatNumber, formatMoney, timeAgo, countdown, parseDate,
        statusBadge, statusLabel, statusMeta, stars, normalizeStatus,
        label, hasArabic,
        avatar, resolveImage,
        toast, setBusy, alert, errorMessage, emptyState, starPicker, firstFieldError
    };

    global.SanaiUi = Ui;
})(window);
