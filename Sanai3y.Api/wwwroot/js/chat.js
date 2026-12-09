/*
 * Sanai3y conversation page.
 * Loads GET /api/chats/{id}/messages for history, joins the conversation group on
 * /hubs/chat for live ReceiveMessage events, and sends through the hub while the
 * connection is up (falling back to a refresh if the hub is unavailable).
 */
(function (global) {
    'use strict';

    const { $, el, clear, formatMoney, formatDateTime, timeAgo, avatar, label, statusLabel, errorMessage } = global.SanaiUi;

    let conversationId = 0;
    let me = null;
    let messages = [];
    let peerName = '';

    // ------------------------------------------------------------ helpers

    function isMine(message) {
        return me && message.senderId === me.userId;
    }

    // The peer is the other sender in the conversation.
    function resolvePeer() {
        const other = messages.find((m) => !isMine(m));
        if (other) {
            peerName = other.senderName || peerName;
            return;
        }
        // No messages yet: the only known name is our own, so show a neutral label.
        if (!peerName) peerName = me && me.role === 'Customer' ? 'الحرفي' : 'العميل';
    }

    function paintPeer() {
        resolvePeer();
        $('#peer-name').textContent = peerName;

        const avatarNode = $('#peer-avatar');
        clear(avatarNode);
        avatarNode.textContent = (peerName || '؟').trim().charAt(0);
        avatarNode.classList.add('avatar-lg');

        $('#peer-role').textContent = me && me.role === 'Customer' ? 'حرفي معتمد على صنايعي' : 'عميل على صنايعي';
    }

    // ------------------------------------------------------------- messages

    function daySeparator(date) {
        return el('div', { class: 'chat-day' }, el('span', null, formatDateTime(date).split('،')[0] || timeAgo(date)));
    }

    function containsDay(container, date) {
        const key = new Date(date).toDateString();
        return Array.from(container.querySelectorAll('[data-day]')).some((n) => n.dataset.day === key);
    }

    function bubble(message) {
        const mine = isMine(message);
        return el('div', { class: 'chat-row' + (mine ? ' mine' : ''), dataset: { id: message.id } },
            !mine ? el('span', { class: 'chat-author tiny muted' }, message.senderName) : null,
            el('div', { class: 'bubble' + (mine ? ' mine' : '') },
                el('p', { class: 'bubble-text' }, message.body),
                el('time', { class: 'bubble-time', datetime: message.sentAt }, formatDateTime(message.sentAt).split('،').pop().trim())
            )
        );
    }

    function paint() {
        paintPeer();
        const stream = $('#chat-stream');
        clear(stream);

        if (!messages.length) {
            $('#chat-empty').classList.remove('is-hidden');
            return;
        }
        $('#chat-empty').classList.add('is-hidden');

        const sorted = messages.slice().sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt));
        let lastDay = null;
        sorted.forEach((message) => {
            const key = new Date(message.sentAt).toDateString();
            if (key !== lastDay) {
                const sep = daySeparator(message.sentAt);
                sep.dataset.day = key;
                stream.appendChild(sep);
                lastDay = key;
            }
            stream.appendChild(bubble(message));
        });
        scrollToEnd();
    }

    function appendMessage(message) {
        if (!message || messages.some((m) => m.id === message.id)) return;
        messages.push(message);

        const stream = $('#chat-stream');
        const key = new Date(message.sentAt).toDateString();
        if (!containsDay(stream, message.sentAt)) {
            const sep = daySeparator(message.sentAt);
            sep.dataset.day = key;
            stream.appendChild(sep);
        }
        $('#chat-empty').classList.add('is-hidden');
        stream.appendChild(bubble(message));
        paintPeer();
        scrollToEnd();
    }

    function scrollToEnd() {
        const stream = $('#chat-stream');
        stream.scrollTop = stream.scrollHeight;
    }

    // ------------------------------------------------------------- context

    async function paintRequestContext() {
        // Best-effort: try to show a request summary chip when the URL carries one.
        const requestId = new URLSearchParams(global.location.search).get('request');
        if (!requestId) return;

        try {
            const request = await global.SanaiApi.get(`/api/requests/${requestId}`);
            const chip = $('#chat-request-chip');
            clear(chip);
            chip.appendChild(el('span', { class: 'crc-ico', 'aria-hidden': 'true' }, '🛠️'));
            chip.appendChild(el('div', { class: 'crc-body' },
                el('strong', null, request.description.split('\n')[0].slice(0, 80)),
                el('span', { class: 'muted small' }, `${label(request.professionName)} • ${label(request.districtName)}`)
            ));
            chip.appendChild(el('span', { class: 'crc-price' }, statusLabel(request.status)));
            chip.hidden = false;

            const link = $('#chat-request-link');
            link.href = `/requests/${request.id}`;
            link.hidden = false;
            $('#chat-status').textContent = statusLabel(request.status);
        } catch {
            /* no request context available — the chat still works */
        }
    }

    // -------------------------------------------------------------- sending

    async function send(text) {
        const body = (text || '').trim();
        const errorBox = $('#chat-error');
        errorBox.hidden = true;

        if (!body) return;
        if (body.length > 1000) {
            errorBox.hidden = false;
            errorBox.textContent = 'الرسالة أطول من 1000 حرف.';
            return;
        }

        const button = $('#chat-send');
        const input = $('#chat-input');
        button.disabled = true;
        try {
            const connection = global.SanaiRealtime && global.SanaiRealtime.connection;
            if (connection && connection.state === global.signalR.HubConnectionState.Connected) {
                await connection.invoke('SendMessage', conversationId, body);
                input.value = '';
                autosize(input);
                // The echo arrives through ReceiveMessage; if the hub is silent, pull once.
                global.setTimeout(refreshIfMissing, 1200);
            } else {
                errorBox.hidden = false;
                errorBox.textContent = 'انقطع الاتصال المباشر. جارٍ إعادة الاتصال، حاول بعد ثوانٍ.';
            }
        } catch (error) {
            errorBox.hidden = false;
            errorBox.textContent = error.message || 'تعذر إرسال الرسالة.';
        } finally {
            button.disabled = false;
            input.focus();
        }
    }

    function refreshIfMissing() {
        // Safety net when the hub echo was dropped.
        const lastBody = messages.length ? messages[messages.length - 1].body : null;
        if (lastBody === $('#chat-input').dataset.lastSent) return;
        load();
    }

    function autosize(input) {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 160) + 'px';
    }

    // ---------------------------------------------------------------- load

    async function load() {
        try {
            const result = await global.SanaiApi.get(`/api/chats/${conversationId}/messages`);
            messages = Array.isArray(result) ? result : (result.items || []);
            paint();
        } catch (error) {
            const box = $('#chat-error');
            box.hidden = false;
            box.textContent = error.status === 400 ? 'ليس لديك صلاحية لعرض هذه المحادثة.' : errorMessage(error);
        }
    }

    async function joinHub() {
        if (!global.SanaiRealtime) return;
        const connection = global.SanaiRealtime.start();
        if (!connection) return;
        try {
            if (connection.state !== global.signalR.HubConnectionState.Connected) {
                await connection.start();
            }
            await connection.invoke('JoinConversation', conversationId);
        } catch {
            /* history still loads; live updates resume on reconnect */
        }
    }

    function wire() {
        const form = $('#chat-form');
        const input = $('#chat-input');

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            input.dataset.lastSent = input.value.trim();
            send(input.value);
        });

        input.addEventListener('input', () => autosize(input));
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                form.dispatchEvent(new Event('submit', { cancelable: true }));
            }
        });

        global.addEventListener('sanai3y:message', (event) => {
            const message = event.detail;
            if (message && message.conversationId === conversationId) appendMessage(message);
        });
    }

    async function init() {
        const page = $('#chat-page');
        if (!page) return;

        conversationId = Number(page.dataset.conversationId);
        me = global.SanaiSession.current();

        wire();
        await load();
        await Promise.all([joinHub(), paintRequestContext()]);
        $('#chat-input').focus();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
