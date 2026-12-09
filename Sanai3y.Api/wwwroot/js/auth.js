/*
 * Sanai3y authentication pages (login + register).
 * Posts to the Auth API, stores the session, and lets the browser send the token to
 * the MVC shell through a mirrored cookie so server-side [Authorize] on pages works.
 */
(function (global) {
    'use strict';

    const { $, $$, setBusy, alert, errorMessage, toast } = global.SanaiUi;

    const AUTH_COOKIE = 'sanai3y.auth';
    const ROLE_HOME = { Customer: '/requests/mine', Worker: '/worker/requests', Admin: '/admin' };

    // Mirror the bearer token into a path-wide cookie so page requests carry it.
    function rememberForPages(token) {
        const seconds = 60 * 60 * 24 * 7;
        document.cookie = `${AUTH_COOKIE}=${encodeURIComponent(token)}; path=/; max-age=${seconds}; samesite=lax`;
    }

    function forgetFromPages() {
        document.cookie = `${AUTH_COOKIE}=; path=/; max-age=0; samesite=lax`;
    }

    function landingFor(role, returnUrl) {
        if (returnUrl && returnUrl.charAt(0) === '/' && returnUrl.indexOf('//') !== 0) return returnUrl;
        return ROLE_HOME[role] || '/';
    }

    function completeSignIn(result, button, returnUrl) {
        const user = global.SanaiSession.signIn(result);
        rememberForPages(result.token);
        toast(`أهلاً بك، ${user.fullName.split(' ')[0]}!`, 'success');
        setTimeout(() => { global.location.href = landingFor(user.role, returnUrl); }, 450);
    }

    function wirePasswordToggles() {
        $$('[data-toggle-password]').forEach((button) => {
            button.addEventListener('click', () => {
                const input = document.getElementById(button.dataset.togglePassword);
                if (!input) return;
                const show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                button.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
            });
        });
    }

    // ------------------------------------------------------------- login

    function initLogin() {
        const form = $('#login-form');
        if (!form) return;

        $$('[data-demo]').forEach((button) => {
            button.addEventListener('click', () => {
                $('#email').value = button.dataset.demo;
                $('#password').value = 'Demo@1234';
            });
        });

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const box = $('#login-error');
            alert(box, '');

            const email = $('#email').value.trim();
            const password = $('#password').value;
            if (!email || !password) {
                alert(box, 'يرجى إدخال البريد الإلكتروني وكلمة المرور.');
                return;
            }

            const button = $('#login-submit');
            setBusy(button, true, 'جارٍ الدخول…');
            try {
                const result = await global.SanaiApi.post('/api/auth/login', { email, password });
                completeSignIn(result, button, form.returnUrl.value);
            } catch (error) {
                setBusy(button, false);
                alert(box, localizeError(error));
            }
        });
    }

    // ---------------------------------------------------------- register

    function passwordScore(value) {
        let score = 0;
        if (value.length >= 8) score++;
        if (/[A-Za-z\u0600-\u06FF]/.test(value) && /\d/.test(value)) score++;
        if (value.length >= 12 || /[^A-Za-z0-9]/.test(value)) score++;
        return score;
    }

    function initRegister() {
        const form = $('#register-form');
        if (!form) return;

        const password = $('#password');
        const strength = $('#strength');

        password.addEventListener('input', () => {
            const score = passwordScore(password.value);
            strength.dataset.score = String(score);
            const label = $('#strength-label');
            if (!password.value) {
                label.textContent = 'استخدم ٨ رموز على الأقل، تتضمن حرفًا ورقمًا أو رمزًا كبيرًا.';
            } else if (score <= 1) {
                label.textContent = 'كلمة مرور ضعيفة.';
            } else if (score === 2) {
                label.textContent = 'كلمة مرور متوسطة.';
            } else {
                label.textContent = 'كلمة مرور قوية.';
            }
        });

        $$('input[name="role"]').forEach((radio) => {
            radio.addEventListener('change', () => {
                const hint = $('#role-hint');
                if (radio.value === '2' && radio.checked) {
                    hint.innerHTML = 'قدّم خدماتك المهنية وشهاداتك ليتم توثيق حسابك من فريق صنايعي.';
                } else if (radio.checked) {
                    hint.textContent = 'نحن نبحث عن فنيين موثوقين لإصلاحات وصيانة منزلك بكل سهولة وضمان معتمد.';
                }
            });
        });

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const box = $('#register-error');
            alert(box, '');

            const role = Number((form.querySelector('input[name="role"]:checked') || {}).value || 1);
            const payload = {
                fullName: $('#fullName').value.trim(),
                email: $('#email').value.trim(),
                phoneNumber: $('#phoneNumber').value.trim(),
                password: password.value,
                role
            };

            if (payload.fullName.length < 2) {
                alert(box, 'يرجى إدخال الاسم بالكامل.');
                return;
            }
            if (payload.password.length < 8) {
                alert(box, 'كلمة المرور يجب أن تكون ٨ أحرف على الأقل.');
                return;
            }
            if (!$('#terms').checked) {
                alert(box, 'يجب الموافقة على شروط الاستخدام وسياسة الخصوصية.');
                return;
            }

            const button = $('#register-submit');
            setBusy(button, true, 'جارٍ الإنشاء…');
            try {
                const result = await global.SanaiApi.post('/api/auth/register', payload);
                completeSignIn(result, button, null);
            } catch (error) {
                setBusy(button, false);
                alert(box, localizeError(error));
            }
        });
    }

    // ---------------------------------------------------------- errors

    function localizeError(error) {
        const map = {
            'Email is already registered.': 'هذا البريد الإلكتروني مسجل بالفعل.',
            'Invalid email or password.': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
            'Account is suspended.': 'هذا الحساب موقوف. يرجى التواصل مع الدعم.'
        };
        const message = errorMessage(error);
        return map[message] || message;
    }

    function init() {
        wirePasswordToggles();
        initLogin();
        initRegister();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    global.SanaiAuth = { rememberForPages, forgetFromPages };
})(window);
