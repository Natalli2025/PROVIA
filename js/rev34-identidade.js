'use strict';

(function () {
    const replacements = Object.freeze([
        [
            'Protótipo demonstrativo REV.22.3: dados fictícios, sem conexão com o Neon, autenticação real ou registro oficial de notas. Indicadores exibem somente dados locais de demonstração.',
            'PROVIA REV.34 — Ambiente de homologação. Infraestrutura integrada ao Neon PostgreSQL. Os indicadores e funcionalidades legadas permanecem demonstrativos, sem registro acadêmico oficial.'
        ],
        [
            'REV.27.9 · Protótipo demonstrativo · © 2026 PROVIA',
            'REV.34 · Release Candidate · © 2026 PROVIA'
        ],
        [
            'Dados armazenados localmente neste navegador · Sem autenticação ou integração Neon real ·',
            'Ambiente de homologação · Dados legados armazenados localmente · Autenticação institucional em validação ·'
        ],
        [
            'Restaurar demonstração',
            'Restaurar dados demonstrativos'
        ],
        [
            'A IA sugere cursos cadastrados e a demanda passa por validação humana.',
            'A proposta de triagem prevê a indicação de cursos e a validação humana.'
        ]
    ]);

    function translate(value) {
        let result = value;

        for (const [before, after] of replacements) {
            result = result.split(before).join(after);
        }

        return result;
    }

    function metricLabel(count, label) {
        const labels = {
            'demandas demonstrativas': [
                'demanda demonstrativa',
                'demandas demonstrativas'
            ],
            'cursos cadastrados': [
                'curso demonstrativo',
                'cursos demonstrativos'
            ],
            'projetos acadêmicos': [
                'projeto demonstrativo',
                'projetos demonstrativos'
            ]
        };

        const pair = labels[label];

        if (!pair) return label;

        return pair[Number(count) === 1 ? 0 : 1];
    }

    function updateText(root) {
        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT
        );

        let node;

        while ((node = walker.nextNode())) {
            const next = translate(node.nodeValue);

            if (next !== node.nodeValue) {
                node.nodeValue = next;
            }
        }
    }

    function updateMetrics(root) {
        for (const item of root.querySelectorAll(
            '.rev17-metrics > span'
        )) {
            const count = item.querySelector('b');

            if (!count) continue;

            for (const node of item.childNodes) {
                if (node.nodeType !== 3) continue;

                const original = node.nodeValue.trim();
                const label = metricLabel(
                    count.textContent.trim(),
                    original
                );

                if (label !== original) {
                    node.nodeValue = ' ' + label;
                }
            }
        }
    }

    function updateOpportunities(root) {
        const section = root.querySelector(
            '.provia-home-duo-opp'
        );

        if (!section) return;

        const heading = section.querySelector('h2');
        const description = section.querySelector(
            '.provia-duo-opp-heading p'
        );

        if (
            heading &&
            heading.textContent === 'Oportunidades abertas'
        ) {
            heading.textContent =
                'Oportunidades demonstrativas';
        }

        if (
            description &&
            description.textContent ===
                'Encontre um projeto e participe.'
        ) {
            description.textContent =
                'Conheça o fluxo de participação acadêmica em demonstração.';
        }
    }

    function applyIdentity() {
        const app = document.getElementById('app');

        if (!app) return;

        for (const element of app.querySelectorAll(
            '.rev17-banner, .footer-meta, .rev17-metrics, .step-hint'
        )) {
            updateText(element);
        }

        for (const paragraph of app.querySelectorAll('p')) {
            if (
                paragraph.textContent ===
                'A IA sugere cursos cadastrados e a demanda passa por validação humana.'
            ) {
                paragraph.textContent =
                    translate(paragraph.textContent);
            }
        }

        updateMetrics(app);
        updateOpportunities(app);
    }

    if (
        typeof module !== 'undefined' &&
        module.exports
    ) {
        module.exports = { translate, metricLabel };
        return;
    }

    function start() {
        const app = document.getElementById('app');

        if (!app) return;

        applyIdentity();

        const observer = new MutationObserver(
            applyIdentity
        );

        observer.observe(app, {
            childList: true,
            subtree: true,
            characterData: true
        });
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