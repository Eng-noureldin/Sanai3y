/*
 * Sanai3y session helper.
 * Keeps the signed-in user (token + basic profile) in localStorage and hides/shows
 * parts of the shell that depend on the role. The API remains the real guard.
 *
 * The token is a JWT; its payload carries the standard role claim, but the role is
 * also stored at login so the UI can render before any request is made.
 */
(function (global) {
    'use strict';

    const DATA_KEY = 'sanai3y.user';

    const Role = { Customer: 'Customer', Worker: 'Worker', Admin: 'Admin' };

    function read() {
        try {
            const raw = global.localStorage.getItem(DATA_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }

    function save(auth) {
        if (!auth || !auth.token) return null;
        const user = {
            userId: auth.userId,
            fullName: auth.fullName,
            role: roleName(auth.role)
        };
        global.localStorage.setItem(DATA_KEY, JSON.stringify(user));
        return user;
    }

    // AuthResultDto.Role is the numeric UserRole enum (1/2/3).
    function roleName(role) {
        if (typeof role === 'string' && isNaN(Number(role))) return role;
        switch (Number(role)) {
            case 1: return Role.Customer;
            case 2: return Role.Worker;
            case 3: return Role.Admin;
            default: return null;
        }
    }

    function current() {
        if (!global.SanaiApi || !global.SanaiApi.getToken()) return null;
        return read();
    }

    function signIn(auth) {
        global.SanaiApi.setToken(auth.token);
        const user = save(auth);
        global.dispatchEvent(new CustomEvent('sanai3y:auth', { detail: user }));
        return user;
    }

    function signOut() {
        if (global.SanaiApi) global.SanaiApi.clearToken();
        global.localStorage.removeItem(DATA_KEY);
        if (global.SanaiRealtime) global.SanaiRealtime.stop();
        global.dispatchEvent(new CustomEvent('sanai3y:auth', { detail: null }));
    }

    function hasRole() {
        const user = current();
        if (!user) return false;
        const wanted = Array.prototype.slice.call(arguments);
        return wanted.length === 0 || wanted.indexOf(user.role) !== -1;
    }

    function firstName() {
        const user = current();
        if (!user || !user.fullName) return '';
        return user.fullName.trim().split(/\s+/)[0];
    }

    function initials() {
        const user = current();
        if (!user || !user.fullName) return '';
        const parts = user.fullName.trim().split(/\s+/);
        return (parts[0] || '').charAt(0) + (parts[1] ? parts[1].charAt(0) : '');
    }

    const SanaiSession = {
        Role,
        current,
        signIn,
        signOut,
        hasRole,
        firstName,
        initials
    };

    global.SanaiSession = SanaiSession;
})(window);
