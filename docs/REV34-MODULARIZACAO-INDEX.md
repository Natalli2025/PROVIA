# PROVIA REV.34 — Extração conservadora do index.html

A versão original foi usada exclusivamente como fonte. Foram extraídos os 51 blocos CSS e os 2 blocos JavaScript inline para arquivos externos, **sem reordenar, reescrever, minificar ou remover seu conteúdo**. As folhas de estilo permanecem na ordem original de carregamento. Os scripts externos clássicos (sem async/defer) executam no mesmo ponto do documento. A referência existente ao `js/neon-auth.bundle.js` foi mantida.

Esta etapa **não refatora a lógica interna** do JavaScript principal (que ainda é volumoso), pois dividi-la por funções sem teste de integração de navegador poderia mudar escopo e inicialização. A separação por domínio deve ocorrer em uma etapa seguinte, com testes de regressão das salas. Nenhum endpoint, permissão, dado do Neon ou comportamento de localStorage foi alterado.

Para a execução, sirva o projeto por um servidor HTTP que suporte os caminhos absolutos `/css/...` e `/js/...` (por exemplo, o Vercel); abrir o arquivo HTML diretamente via `file://` não resolve esses caminhos, assim como já ocorria com o bundle Neon.

## Verificações
- Hash SHA-256 do conteúdo original de cada bloco salvo no `docs/REV34-MODULARIZACAO-MANIFESTO.json`.
- Teste de sintaxe Node dos dois scripts extraídos.
- Verificação de reconstrução exata do HTML original com os blocos extraídos.
- **Não foram realizados testes ponta a ponta em navegador nem deploy.**
