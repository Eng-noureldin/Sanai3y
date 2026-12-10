// Sanai3y.Api/wwwroot/js/auth.js
// Session (JWT + user in localStorage), the client-side page guard, and role-based navigation.
// The guard only hides the UI. The real protection is [Authorize] on the /api actions.
(function () {
  'use strict';

  var USER_KEY = 'sanai3y.user';
  var LOGIN_URL = '/account/login';

  // Where each role lands after login when there is no returnUrl.
  // Every role now has its landing page.
  var HOME_BY_ROLE = { Customer: '/requests/mine', Worker: '/worker/requests', Admin: '/admin' };

  // ---------- Session ----------
  function decodeToken(token) {
    try {
      var payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      var json = decodeURIComponent(atob(payload).split('').map(function (c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));
      return JSON.parse(json);
    } catch (e) { return null; }
  }

  function isTokenExpired(token) {
    var claims = decodeToken(token);
    if (!claims || !claims.exp) return true;
    return claims.exp * 1000 <= Date.now();
  }

  function readUser() {
    try {
      var raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function clearSession() {
    window.SanaiApi.clearToken();
    try { localStorage.removeItem(USER_KEY); } catch (e) { /* storage blocked */ }
  }

  function isLoggedIn() {
    var token = window.SanaiApi.getToken();
    if (!token || !readUser()) return false;
    if (isTokenExpired(token)) { clearSession(); return false; }
    return true;
  }

  function currentUser() {
    return isLoggedIn() ? readUser() : null;
  }

  function role() {
    var u = currentUser();
    return u ? u.role : null;
  }

  function hasRole(roles) {
    var current = role();
    if (!current) return false;
    var list = [].concat(roles || []).filter(Boolean);
    return list.length === 0 || list.indexOf(current) !== -1;
  }

  // Stores the AuthResultDto { token, userId, fullName, role } returned by POST auth/login and auth/register.
  function saveSession(result) {
    var roleName = window.SanaiUi.roleName(result.role);
    window.SanaiApi.setToken(result.token);
    try {
      localStorage.setItem(USER_KEY, JSON.stringify({ userId: result.userId, fullName: result.fullName, role: roleName }));
    } catch (e) { /* storage blocked */ }
    return readUser();
  }

  // ---------- Redirects ----------
  // Only same-site paths are allowed as returnUrl (blocks open redirects).
  function safeReturnUrl(url) {
    if (!url || url.charAt(0) !== '/' || url.charAt(1) === '/' || url.charAt(1) === '\\') return null;
    return url;
  }

  function goToLogin() {
    var here = window.location.pathname + window.location.search;
    var target = LOGIN_URL;
    if (here.indexOf('/account/') !== 0) target += '?returnUrl=' + encodeURIComponent(here);
    window.location.replace(target);
  }

  // Call after a successful login/register.
  function afterLogin(result, returnUrl) {
    var user = saveSession(result);
    window.location.assign(safeReturnUrl(returnUrl) || HOME_BY_ROLE[user.role] || '/');
  }

  function logout() {
    if (window.SanaiRealtime) window.SanaiRealtime.stop();
    clearSession();
    window.location.assign('/');
  }

  // Called by api.js when the server rejects a token that was sent.
  function expireSession() {
    clearSession();
    if (window.SanaiRealtime) window.SanaiRealtime.stop();
    if (window.location.pathname.indexOf('/account/') !== 0) goToLogin();
  }

  // ---------- Page guard ----------
  // roles: 'Customer' | ['Customer','Worker'] | [] (any logged-in user).
  // Returns true when the visitor may stay; otherwise redirects and returns false.
  function requireRole(roles) {
    if (!isLoggedIn()) { goToLogin(); return false; }
    if (!hasRole(roles)) { window.location.replace('/'); return false; }
    return true;
  }

  // <body data-require-role="Customer,Worker"> (set by _Layout from ViewData["RequireRole"]).
  // An empty value means "any logged-in user". The content stays hidden until the guard passes.
  function enforceBodyGuard() {
    var body = document.body;
    if (!body.hasAttribute('data-require-role')) return;
    var roles = body.getAttribute('data-require-role').split(',').map(function (r) { return r.trim(); }).filter(Boolean);
    if (requireRole(roles)) body.classList.add('s3-ready');
  }

  // ---------- Navigation ----------
  // data-show="guest" | "auth" | "Customer" | "Worker" | "Admin" (space separated, any match shows it).
  function applyNav() {
    var logged = isLoggedIn();
    var current = role();
    document.querySelectorAll('[data-show]').forEach(function (el) {
      var rules = el.getAttribute('data-show').split(/\s+/);
      var visible = rules.some(function (rule) {
        if (rule === 'guest') return !logged;
        if (rule === 'auth') return logged;
        return logged && rule === current;
      });
      el.hidden = !visible;
    });

    var user = currentUser();
    document.querySelectorAll('[data-user-name]').forEach(function (el) {
      el.textContent = user ? user.fullName : '';
    });
    document.querySelectorAll('[data-user-role]').forEach(function (el) {
      el.textContent = user ? window.SanaiUi.roleLabel(user.role) : '';
    });
    var path = window.location.pathname.replace(/\/+$/, '') || '/';
    document.querySelectorAll('.s3-nav a[href]').forEach(function (a) {
      var href = a.getAttribute('href').replace(/\/+$/, '') || '/';
      var active = href === '/' ? path === '/' : (path === href || path.indexOf(href + '/') === 0);
      if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  // Click handlers are bound once, on the document, so re-running applyNav() never stacks listeners.
  var handlersBound = false;
  function bindHandlersOnce() {
    if (handlersBound) return;
    handlersBound = true;
    document.addEventListener('click', function (e) {
      var logoutEl = e.target.closest('[data-logout]');
      if (logoutEl) { e.preventDefault(); logout(); return; }

      var toggle = e.target.closest('[data-nav-toggle]');
      var nav = document.getElementById('s3-nav');
      if (toggle && nav) {
        var open = nav.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
    });
  }

  function init() {
    bindHandlersOnce();
    enforceBodyGuard();
    applyNav();
  }

  window.SanaiAuth = {
    isLoggedIn: isLoggedIn,
    user: currentUser,
    role: role,
    hasRole: hasRole,
    saveSession: saveSession,
    afterLogin: afterLogin,
    logout: logout,
    expireSession: expireSession,
    requireRole: requireRole,
    safeReturnUrl: safeReturnUrl
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
