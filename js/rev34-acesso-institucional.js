'use strict';

(function () {

    const blocked = Object.freeze([
        'login',
        'pick',
        'register',
        'demoLogin',
        'publicApplyAuth',
        'publicDemoStudentLogin',
        'publicDemoStudentLoginSubmit',
        'publicDemoRegister',
        'publicDemoRegisterSubmit',
        'confirmPublicApply',
        'publicApplySubmit',
        'submitIdea',
        'pv30AccountStep',
        'pv30Finish',
        'pv30Login',
        'pv30LoginSubmit'
    ]);

    const preserved = Object.freeze([
        'proviaLoginReal',
        'proviaAbrirAreaAutenticada',
        'closeModal',
        'render',
        'go',
        'workspace'
    ]);

    const message =
        'Funcionalidade temporariamente indisponivel durante a homologacao institucional da PROVIA.';

    function deny(event) {
        if (event && typeof event.preventDefault === 'function') {
            event.preventDefault();
        }

        if (typeof window !== 'undefined') {
            window.alert(message);
        }

        return false;
    }

    function install(target) {
        const missing = blocked.filter(
            name => typeof target[name] !== 'function'
        );

        if (missing.length) {
            throw new Error(
                'LEGACY_ENTRY_NOT_FOUND: ' + missing.join(',')
            );
        }

        for (const name of blocked) {
            target[name] = deny;

            if (target[name] !== deny) {
                throw new Error(
                    'LEGACY_ENTRY_NOT_BLOCKED: ' + name
                );
            }
        }

        return blocked.length;
    }

    function removeDemoControls(root) {
        if (!root) return;

        const selectors = [
            '.provia-auth-demo-btn',
            '[onclick="login()"]',
            '[onclick="pv30Login()"]',
            '[onclick="auth(\'cadastro\')"]',
            '[onclick="auth(\'register\')"]'
        ];

        for (const element of root.querySelectorAll(
            selectors.join(',')
        )) {
            element.hidden = true;
            element.style.display = 'none';
        }

        for (const element of root.querySelectorAll(
            'div, section, aside'
        )) {
            const button = element.querySelector(
                '.provia-auth-demo-btn'
            );

            if (
                button &&
                element.textContent.includes(
                    'Ambiente de demonstra'
                ) &&
                element.textContent.length < 350
            ) {
                element.hidden = true;
                element.style.display = 'none';
            }
        }

        for (const button of root.querySelectorAll('button')) {
            const label = button.textContent.trim();

            if (
                label === 'Primeiro acesso' ||
                label.startsWith('Entrar como solicitante')
            ) {
                button.disabled = true;
                button.title = message;
            }
        }
    }

    if (
        typeof module !== 'undefined' &&
        module.exports
    ) {
        module.exports = {
            blocked,
            preserved,
            deny,
            install
        };
        return;
    }

    install(window);

    function start() {
        const modal = document.getElementById('modal');
        const app = document.getElementById('app');

        function refresh() {
            removeDemoControls(modal);
            removeDemoControls(app);
        }

        refresh();

        const observer = new MutationObserver(refresh);

        for (const root of [modal, app]) {
            if (root) {
                observer.observe(root, {
                    childList: true,
                    subtree: true
                });
            }
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener(
            'DOMContentLoaded',
            start,
            { once: true }
        );
    } else {
        start();
    }

})();