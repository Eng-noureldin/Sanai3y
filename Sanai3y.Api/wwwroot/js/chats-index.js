// Sanai3y.Api/wwwroot/js/chats-index.js
// Chat page /chats/{id}[?request={requestId}]. History: GET chats/{id}/messages.
// Live: SignalR (JoinConversation, SendMessage, 'sanai3y:message' events from signalr.js).
// The server broadcasts new messages to the conversation; messages are de-duplicated by id.
(function () {
  'use strict';

  var esc = SanaiUi.escapeHtml;
  var root = document.getElementById('chat-root');
  var convId = root.getAttribute('data-conversation-id');
  var me = String((SanaiAuth.user() || {}).userId || '');
  var requestId = SanaiUi.queryParam('request');

  var msgsEl = document.getElementById('chat-msgs');
  var form = document.getElementById('chat-form');
  var input = document.getElementById('chat-input');
  var sendBtn = document.getElementById('chat-send');

  var messages = [];
  var seen = {};
  var lastEventAt = 0;

  function normalize(m) {
    return {
      id: m.id !== undefined ? m.id : null,
      conversationId: m.conversationId !== undefined ? m.conversationId : null,
      senderId: m.senderId !== undefined ? m.senderId : null,
      senderName: m.senderName || m.senderFullName || '',
      body: m.body !== undefined ? m.body : (m.text !== undefined ? m.text : m.content),
      sentAt: m.sentAt || m.createdAt || null
    };
  }

  // Returns true when the message was new and belongs to this conversation.
  function add(raw) {
    var m = normalize(raw);
    if (m.body === undefined || m.body === null) return false;
    if (m.conversationId !== null && String(m.conversationId) !== String(convId)) return false;
    if (m.id !== null) {
      if (seen[m.id]) return false;
      seen[m.id] = true;
    }
    messages.push(m);
    return true;
  }

  function render() {
    var nearBottom = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80;
    if (!messages.length) {
      msgsEl.innerHTML = '<p class="s3-msgs__empty">لا توجد رسائل بعد. ابدأ المحادثة بكتابة أول رسالة.</p>';
      return;
    }
    var sorted = messages.slice().sort(function (a, b) {
      var da = SanaiUi.parseDate(a.sentAt), db = SanaiUi.parseDate(b.sentAt);
      return (da && db ? da - db : 0) || (Number(a.id) - Number(b.id) || 0);
    });
    msgsEl.innerHTML = sorted.map(function (m) {
      var mine = String(m.senderId) === me;
      var who = mine ? 'أنا' : (m.senderName || 'الطرف الآخر');
      return '<div class="s3-msg' + (mine ? ' s3-msg--mine' : '') + '">' +
        '<p class="s3-msg__body">' + esc(m.body) + '</p>' +
        '<span class="s3-msg__meta">' + esc(who) + ' · ' + esc(SanaiUi.formatDate(m.sentAt, true)) + '</span></div>';
    }).join('');
    if (nearBottom) msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  async function loadMessages() {
    var data = await SanaiApi.get('chats/' + encodeURIComponent(convId) + '/messages');
    var list = Array.isArray(data) ? data : (data && data.items) || [];
    messages = [];
    seen = {};
    list.forEach(add);
    render();
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  // The hub may send the message object alone or with the conversation id next to it.
  function messageFromEvent(detail) {
    var obj = null, conv = null;
    (detail.args || []).forEach(function (a) {
      if (a && typeof a === 'object') obj = a;
      else if (conv === null && /^\d+$/.test(String(a))) conv = a;
    });
    if (obj && conv !== null && obj.conversationId === undefined) obj.conversationId = conv;
    return obj;
  }

  document.addEventListener('sanai3y:message', function (e) {
    lastEventAt = Date.now();
    var obj = messageFromEvent(e.detail || {});
    if (obj && add(obj)) render();
  });
  document.addEventListener('sanai3y:reconnected', function () { loadMessages().catch(function () { /* next event retries */ }); });

  async function send() {
    var text = input.value.trim();
    if (!text) return;
    SanaiUi.clearError('#chat-error');
    sendBtn.disabled = true;
    var sentAt = Date.now();
    try {
      var result = await SanaiRealtime.sendMessage(convId, text);
      input.value = '';
      if (result && typeof result === 'object' && add(result)) render();
      // If the server sent no echo (no event and no returned message), re-read the history once.
      setTimeout(function () {
        if (lastEventAt < sentAt) loadMessages().catch(function () { /* ignore */ });
      }, 900);
    } catch (err) {
      SanaiUi.showError('#chat-error', err);
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); send(); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
  });

  async function init() {
    if (requestId && /^\d+$/.test(requestId)) {
      var back = document.getElementById('chat-back');
      back.href = '/requests/' + requestId;
      back.hidden = false;
    }
    try {
      await loadMessages();
    } catch (err) {
      form.hidden = true;
      SanaiUi.showError('#chat-error', err);
      return;
    }
    try {
      await SanaiRealtime.joinConversation(convId);
    } catch (err) {
      var notice = document.getElementById('chat-notice');
      notice.textContent = 'الرسائل الفورية غير متاحة الآن، حدّث الصفحة لإعادة المحاولة.';
      notice.hidden = false;
    }
  }

  init();
})();
