# REV.34 — Central do Proprietário e ambiente demonstrativo (14/11/2026)

## Decisões recuperadas
- Administração Global representa o proprietário do negócio PROVIA, separada da operação acadêmica.
- Central do Proprietário deve abranger clientes/instituições, manutenção individual, reparos, ferramentas, suporte técnico e gestão empresarial.
- Acesso técnico excepcional deve ser temporário, justificado e auditado; isolamento institucional é obrigatório.
- Preservar REV.33, Neon e Design Orbit; prazo de apresentação informado anteriormente: 5 dias.
- A tela REV.33 ainda exibe o Ambiente de Demonstração. Solicitação atual: retirar do produto final; não foi encontrada evidência de remoção anterior.

## Entrega isolada
- `admin-global-rev34.html`, `css/admin-global-rev34.css`, `js/admin-global-rev34.js`: página independente da REV.33, com abas Instituições, Organizações externas, Operação e suporte, Governança.
- A aba Instituições tenta obter token Neon Auth e consulta `/api/admin-instituicoes`; dados renderizados como texto, sem simulação ou escrita. As demais abas indicam honestamente funcionalidades ainda não conectadas.
- A página não está integrada ao menu do index e não está publicada na Vercel. Não alegar que ela está funcional ponta a ponta sem Preview e testes reais.
- O ambiente demonstrativo do `index.html` legado NÃO foi removido nesta etapa: alteração exige localizar renderização dinâmica em `js/legado/aplicacao-principal.js` e executar regressão de login, primeiro acesso e sessões. Não remover por CSS de forma frágil.
- `/api/admin-instituicoes` já existe, GET restrito a ADMIN_GLOBAL, mas precisa de homologação HTTP na REV.34.
- API POST de aprovação dupla existe e permanece desligada por padrão. A interface de decisões reais depende de GET autorizado de solicitações e testes Neon Auth.

## Critérios para concluir
1. Remover o acesso de demonstração na interface REV.34 sem alterar autenticação real nem REV.33.
2. Integrar central ao menu com autorização no servidor, não apenas ocultação de botão.
3. Construir APIs autorizadas e telas reais de contratos/planos, suporte, manutenção e ferramentas, cada uma com RLS e trilha.
4. Homologar Preview REV.34 e testes de navegador.
5. Nunca realizar merge na main ou deploy/migração produtivos sem autorização adicional.
