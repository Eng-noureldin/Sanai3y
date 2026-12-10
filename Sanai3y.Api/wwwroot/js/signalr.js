// Sanai3y.Api/wwwroot/js/signalr.js
// One SignalR connection to /hubs/chat for the whole site.
// Server -> client: ReceiveNotification, ReceiveMessage. Client -> server: JoinConversation, SendMessage.
// Pages listen to document events:
//   'sanai3y:notification'  event.detail = { data, args }
//   'sanai3y:message'       event.detail = { data, args }   (data = first argument sent by the hub)
(function () {
  'use strict';

  var connection = null;
  var starting = null;
  var joined = {}; // conversation ids to re-join after a reconnect

  function emit(name, args) {
    document.dispatchEvent(new CustomEvent(name, { detail: { data: args[0], args: args } }));
  }

  function build() {
    var conn = new window.signalR.HubConnectionBuilder()
      .withUrl('/hubs/chat', {
        accessTokenFactory: function () { return window.SanaiApi.getToken() || ''; }
      })
      .withAutomaticReconnect()
      .build();

    conn.on('ReceiveNotification', function () { emit('sanai3y:notification', Array.prototype.slice.call(arguments)); });
    conn.on('ReceiveMessage', function () { emit('sanai3y:message', Array.prototype.slice.call(arguments)); });

    conn.onreconnected(function () {
      Object.keys(joined).forEach(function (id) {
        conn.invoke('JoinConversation', Number(id)).catch(function () { /* the next send will report it */ });
      });
      document.dispatchEvent(new CustomEvent('sanai3y:reconnected'));
    });
    return conn;
  }

  // Returns the connection, or null when the client library is missing or nobody is logged in.
  function start() {
    if (!window.signalR) { console.warn('SignalR client library is not loaded.'); return Promise.resolve(null); }
    if (!window.SanaiAuth || !window.SanaiAuth.isLoggedIn()) return Promise.resolve(null);
    if (connection && connection.state === 'Connected') return Promise.resolve(connection);
    if (starting) return starting;

    connection = build();
    starting = connection.start()
      .then(function () { return connection; })
      .catch(function (e) { console.error('SignalR start failed', e); connection = null; return null; })
      .then(function (conn) { starting = null; return conn; });
    return starting;
  }

  function stop() {
    joined = {};
    if (!connection) return Promise.resolve();
    var conn = connection;
    connection = null;
    return conn.stop().catch(function () { /* already stopped */ });
  }

  async function ready() {
    var conn = await start();
    if (!conn) throw new Error('تعذر الاتصال بالمحادثة المباشرة. حدّث الصفحة وحاول مرة أخرى.');
    return conn;
  }

  async function joinConversation(conversationId) {
    var conn = await ready();
    await conn.invoke('JoinConversation', Number(conversationId));
    joined[conversationId] = true;
  }

  async function sendMessage(conversationId, text) {
    var conn = await ready();
    return conn.invoke('SendMessage', Number(conversationId), text);
  }

  window.SanaiRealtime = {
    start: start,
    stop: stop,
    joinConversation: joinConversation,
    sendMessage: sendMessage
  };

  function boot() { start(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
