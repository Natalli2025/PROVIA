
async function proviaRestaurarSessao() {
    try {
        if (typeof window.PROVIA_NEON_AUTH?.token !== 'function') {
            return;
        }

        const token = await window.PROVIA_NEON_AUTH.token();

        if (!token) {
            return;
        }

        const resposta = await fetch('/api/me', {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`
            },
            cache: 'no-store'
        });

        if (!resposta.ok) {
            return;
        }

        const perfil = await resposta.json();

        if (!perfil.ok || perfil.autenticado !== true) {
            return;
        }

        proviaAuthState = {
            autenticado: true,
            admin_global: perfil.admin_global === true,
            perfis_academicos: Array.isArray(perfil.perfis_academicos)
                ? perfil.perfis_academicos
                : []
        };

        render();

    } catch (error) {
        console.warn(
            'PROVIA: não foi possível restaurar a sessão.',
            error
        );
    }
}

window.addEventListener('load', async function () {
    const params = new URLSearchParams(window.location.search);

    if (params.get('auth') === 'reset-password') {
        auth('reset-password');
        return;
    }

    await proviaRestaurarSessao();
});
