/*
 * Sanai3y real-time helper (SignalR).
 *
 * Requires the browser SignalR client to be loaded first, e.g.:
 *   <script src="https://cdn.jsdelivr.net/npm/@@microsoft/signalr@8/dist/browser/signalr.min.js"></script>
 * or a libman copy under wwwroot/lib/signalr/signalr.min.js.
 *
 * If the client library is missing, this file does nothing (pages still work without live updates).
 *
 * The hub authenticates with ?access_token= (handled by Program.cs), so it works from the browser.
 */
(function (global) {
    'use strict';

    let connection = null;

    function start() {
        if (!global.signalR) return null;                 // client lib not loaded — skip
        if (!global.SanaiApi || !global.SanaiApi.getToken()) return null;
        if (connection) return connection;

        connection = new global.signalR.HubConnectionBuilder()
            .withUrl('/hubs/chat', {
                accessTokenFactory: () => global.SanaiApi.getToken()
            })
            .withAutomaticReconnect()
            .build();

        connection.on('ReceiveNotification', (notification) => {
            global.dispatchEvent(new CustomEvent('sanai3y:notification', { detail: notification }));
        });

        connection.on('ReceiveMessage', (message) => {
            global.dispatchEvent(new CustomEvent('sanai3y:message', { detail: message }));
        });

        // Re-read the token on reconnect; drop the connection on a final failure.
        connection.onclose(() => { connection = null; });

        connection.start().catch(() => { connection = null; });

        return connection;
    }

    async function stop() {
        if (!connection) return;
        try { await connection.stop(); } catch { /* ignore */ }
        connection = null;
    }

    const SanaiRealtime = {
        start: start,
        stop: stop,
        get connection() { return connection; }
    };

    global.SanaiRealtime = SanaiRealtime;

    // Start automatically once the page is ready.
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})(window);
