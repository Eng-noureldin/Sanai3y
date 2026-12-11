/*
 * Sanai3y shell.
 * Applies the signed-in state to the shared layout: shows the guest or user controls,
 * filters nav items by role, and handles the user dropdown and the mobile menu.
 */
(function (global) {
    'use strict';

    const { $, $$ } = global.SanaiUi;

    function roleLabel(role) {
        switch (role) {
            case 'Customer': return 'عميل';
            case 'Worker': return 'حرفي';
            case 'Admin': return 'مدير';
            default: return '';
        }
    }

    function applyAuth() {
        const user = global.SanaiSession.current();

        $$('[data-auth="guest"]').forEach((node) => { node.hidden = !!user; });
        $$('[data-auth="user"]').forEach((node) => { node.hidden = !user; });

        // Role-gated links and nav items.
        $$('[data-role]').forEach((node) => {
            const allowed = node.dataset.role.split(',').map((r) => r.trim());
            if (!user) { node.hidden = true; return; }
            node.hidden = allowed.indexOf(user.role) === -1;
        });

        if (user) {
            $$('[data-user-name]').forEach((node) => { node.textContent = user.fullName || ''; });
            $$('[data-user-role]').forEach((node) => { node.textContent = roleLabel(user.role); });
            const avatar = $('[data-user-initial]');
            if (avatar) avatar.textContent = global.SanaiSession.initials() || '؟';
        } else {
            closeDropdown();
        }
    }

    function markActive() {
        const path = global.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
        const controller = document.body.dataset.controller;
        const action = document.body.dataset.action;

        $$('[data-nav]').forEach((link) => {
            const key = link.dataset.nav;
            let active = false;

            if (key === 'home') active = path === '/' || path === '';
            else if (key === 'browse') active = controller === 'workers' && (!action || action === 'index');
            else if (key === 'create') active = controller === 'requests' && action === 'create';
            else if (key === 'mine') active = controller === 'requests' && action === 'mine';
            else if (key === 'nearby') active = controller === 'worker' && action === 'nearby';
            else if (key === 'worker-profile') active = controller === 'worker' && (action === 'profile' || action === 'verification');
            else if (key === 'admin') active = controller === 'admin';

            link.classList.toggle('active', active);
        });
    }

    // ------------------------------------------------------- dropdowns

    function closeDropdown() {
        const dropdown = $('#user-dropdown');
        const chip = $('#user-chip');
        if (dropdown) dropdown.hidden = true;
        if (chip) chip.setAttribute('aria-expanded', 'false');
    }

    function toggleDropdown() {
        const dropdown = $('#user-dropdown');
        const chip = $('#user-chip');
        if (!dropdown) return;
        const willOpen = dropdown.hidden;
        dropdown.hidden = !willOpen;
        if (chip) chip.setAttribute('aria-expanded', String(willOpen));
    }

    function wireDropdown() {
        const chip = $('#user-chip');
        if (chip) {
            chip.addEventListener('click', (e) => { e.stopPropagation(); toggleDropdown(); });
        }

        document.addEventListener('click', (e) => {
            const menu = document.querySelector('.user-menu');
            if (menu && !menu.contains(e.target)) closeDropdown();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeDropdown();
        });

        const logout = $('#logout-button');
        if (logout) {
            logout.addEventListener('click', () => {
                global.SanaiSession.signOut();
                // Clear the cookie that lets MVC pages recognize the session.
                document.cookie = 'sanai3y.auth=; path=/; max-age=0; samesite=lax';
                global.SanaiUi.toast('تم تسجيل الخروج بنجاح.', 'success');
                setTimeout(() => { global.location.href = '/'; }, 400);
            });
        }
    }

    // ------------------------------------------------------ mobile nav

    function wireMobileNav() {
        const toggle = $('#nav-toggle');
        const nav = $('#main-nav');
        if (!toggle || !nav) return;

        toggle.addEventListener('click', () => {
            const open = nav.classList.toggle('open');
            toggle.setAttribute('aria-expanded', String(open));
        });
    }

    // ------------------------------------------------------ admin badge

    // Admins see a live count of workers waiting for verification in the admin nav.
    async function refreshAdminBadge() {
        const badge = $('#nav-pending-count');
        if (!badge || !global.SanaiSession.hasRole('Admin')) return;
        try {
            const stats = await global.SanaiApi.get('/api/admin/stats');
            if (stats && stats.pendingVerifications > 0) {
                badge.hidden = false;
                badge.textContent = global.SanaiUi.formatNumber(stats.pendingVerifications);
            } else {
                badge.hidden = true;
            }
        } catch { /* non-blocking */ }
    }

    function init() {
        wireDropdown();
        wireMobileNav();
        applyAuth();
        markActive();
        refreshAdminBadge();
        global.addEventListener('sanai3y:auth', () => { applyAuth(); refreshAdminBadge(); });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
