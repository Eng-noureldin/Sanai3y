/*
 * Sanai3y API helper.
 * One place for: base URL, the bearer token, JSON parsing, and a single error shape.
 *
 * Usage:
 *   const data = await SanaiApi.get('/api/requests/mine');
 *   await SanaiApi.post('/api/auth/login', { email, password });
 *
 * Errors thrown by this helper are ApiError instances with `status` and `message`,
 * already translated from both { "message": "..." } and ASP.NET ProblemDetails.
 */
(function (global) {
    'use strict';

    const TOKEN_KEY = 'sanai3y.token';

    class ApiError extends Error {
        constructor(message, status, details) {
            super(message);
            this.name = 'ApiError';
            this.status = status;
            this.details = details || null;
        }
    }

    function getToken() {
        return global.localStorage.getItem(TOKEN_KEY);
    }

    function setToken(token) {
        if (!token) {
            global.localStorage.removeItem(TOKEN_KEY);
            return;
        }
        global.localStorage.setItem(TOKEN_KEY, token);
    }

    function clearToken() {
        global.localStorage.removeItem(TOKEN_KEY);
    }

    // Turn any error body into one Arabic-ready message.
    function messageFromBody(body) {
        if (!body) return 'حدث خطأ غير متوقع.';
        if (typeof body === 'string') return body;
        if (body.message) return body.message;                 // ErrorHandlingMiddleware
        if (body.title) return body.title;                     // ProblemDetails
        if (body.errors) {                                     // ValidationProblemDetails
            const first = Object.values(body.errors)[0];
            if (Array.isArray(first) && first.length) return first[0];
            if (typeof first === 'string') return first;
        }
        return 'حدث خطأ غير متوقع.';
    }

    async function request(method, url, options) {
        options = options || {};
        const headers = Object.assign({}, options.headers || {});

        const token = getToken();
        if (token) headers['Authorization'] = 'Bearer ' + token;

        let body = options.body;
        if (body !== undefined && !(body instanceof FormData)) {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }

        const response = await fetch(url, {
            method: method,
            headers: headers,
            body: body
        });

        let payload = null;
        const text = await response.text();
        if (text) {
            try { payload = JSON.parse(text); }
            catch { payload = text; }
        }

        if (!response.ok) {
            if (response.status === 401) clearToken();
            throw new ApiError(messageFromBody(payload), response.status, payload);
        }

        return payload;
    }

    const SanaiApi = {
        tokenKey: TOKEN_KEY,
        ApiError: ApiError,
        getToken: getToken,
        setToken: setToken,
        clearToken: clearToken,

        get: (url, options) => request('GET', url, options),
        post: (url, body, options) => request('POST', url, Object.assign({}, options, { body: body })),
        put: (url, body, options) => request('PUT', url, Object.assign({}, options, { body: body })),
        del: (url, options) => request('DELETE', url, options),

        // Multipart helper (photos, verification documents).
        postForm: (url, formData, options) =>
            request('POST', url, Object.assign({}, options, { body: formData }))
    };

    global.SanaiApi = SanaiApi;
})(window);
