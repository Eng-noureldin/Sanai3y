// Sanai3y.Api/wwwroot/js/api.js
// One fetch wrapper for every page: bearer token, JSON, and one error shape.
(function () {
  'use strict';

  var TOKEN_KEY = 'sanai3y.token';

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
  }
  function setToken(token) {
    try { localStorage.setItem(TOKEN_KEY, token); } catch (e) { /* storage blocked */ }
  }
  function clearToken() {
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* storage blocked */ }
  }

  // Error thrown by every call: { status, message, errors[] }.
  function makeError(status, message, errors) {
    var err = new Error(message);
    err.status = status;
    err.errors = errors || [];
    return err;
  }

  // Accepts { "message": "..." } (BusinessException) and ProblemDetails / ValidationProblemDetails.
  function readErrorBody(status, body) {
    var fallback = {
      0: 'تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.',
      401: 'انتهت الجلسة. سجّل الدخول من جديد.',
      403: 'ليس لديك صلاحية لهذا الإجراء.',
      404: 'العنصر المطلوب غير موجود.',
      500: 'حدث خطأ غير متوقع. حاول مرة أخرى بعد قليل.'
    };
    var message = null;
    var errors = [];

    if (body && typeof body === 'object') {
      if (body.errors && typeof body.errors === 'object') {
        Object.keys(body.errors).forEach(function (key) {
          [].concat(body.errors[key]).forEach(function (m) { if (m) errors.push(String(m)); });
        });
      }
      message = body.message || (errors.length ? errors[0] : null) || body.detail || null;
    } else if (typeof body === 'string' && body.trim() && body.length < 300) {
      message = body.trim();
    }
    return makeError(status, message || fallback[status] || 'تعذر تنفيذ الطلب. راجع البيانات وحاول مرة أخرى.', errors);
  }

  // "cities" -> /api/cities ; "/workers" is used as is. Empty query values are skipped.
  function toUrl(path, query) {
    var url = path.charAt(0) === '/' ? path : '/api/' + path;
    if (query) {
      var params = new URLSearchParams();
      Object.keys(query).forEach(function (k) {
        var v = query[k];
        if (v !== undefined && v !== null && v !== '') params.append(k, v);
      });
      var qs = params.toString();
      if (qs) url += (url.indexOf('?') === -1 ? '?' : '&') + qs;
    }
    return url;
  }

  async function send(method, path, body, query, asBlob) {
    var headers = { Accept: asBlob ? '*/*' : 'application/json' };
    var token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    var init = { method: method, headers: headers };
    if (body instanceof FormData) {
      init.body = body; // the browser sets the multipart boundary
    } else if (body !== undefined && body !== null) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    var res;
    try {
      res = await fetch(toUrl(path, query), init);
    } catch (e) {
      throw readErrorBody(0, null);
    }

    if (res.ok) {
      if (res.status === 204) return null;
      if (asBlob) return res.blob();
      var type = res.headers.get('content-type') || '';
      return type.indexOf('json') !== -1 ? res.json() : res.text();
    }

    var errBody = null;
    try {
      var errType = res.headers.get('content-type') || '';
      errBody = errType.indexOf('json') !== -1 ? await res.json() : await res.text();
    } catch (e) { /* empty body */ }

    // A token was sent and rejected: the session is over (expired, or the user was blocked).
    if (res.status === 401 && token && window.SanaiAuth) {
      window.SanaiAuth.expireSession();
    }
    throw readErrorBody(res.status, errBody);
  }

  window.SanaiApi = {
    get: function (path, query) { return send('GET', path, null, query); },
    post: function (path, body) { return send('POST', path, body); },
    put: function (path, body) { return send('PUT', path, body); },
    del: function (path, query) { return send('DELETE', path, null, query); },
    getBlob: function (path) { return send('GET', path, null, null, true); }, // private images (admin documents)
    getToken: getToken,
    setToken: setToken,
    clearToken: clearToken
  };
})();
