# PROVIA REV.34 — roteiro de homologação funcional da Administração Global

> Escopo: branch experimental `audit/rev34-regressao-estatica-20261118` e Vercel Preview. **Não executar merge, deploy de produção ou alterações no Neon de produção.**

## Evidência já disponível
- CI #116: testes e build aprovados. Isso **não** comprova equivalência visual ou funcional.
- Inspeção estática de `js/rev34-admin-global.js`: oito itens de navegação são renderizados.
- `Visão geral` e `Instituições` utilizam resposta autorizada de `GET /api/admin-instituicoes`.
- `Usuários e vínculos` consulta `GET /api/admin-usuarios-vinculos` sob demanda.
- `Organizações externas`, `Contratos e planos`, `Central de Atendimento`, `Versões e manutenção` e `Permissões e auditoria` são **painéis informativos sem integração**. Não declarar paridade funcional.

## Execução manual (exige navegador e sessão de homologação)

| ID | Procedimento | Critério de aceite | Evidência |
|---|---|---|---|
| H01 | Abrir Preview experimental, autenticar como Admin Global de homologação | Central abre sem erro; nenhuma credencial de produção é necessária | Captura + URL do Preview |
| H02 | Abrir Visão geral | Total e situação das instituições correspondem à API de homologação | Captura e resposta sanitizada |
| H03 | Abrir Instituições, pesquisar nome/sigla e filtrar situação | Resultados, contador e estado vazio coerentes | Captura |
| H04 | Clicar Atualizar dados, alternar de área antes de a resposta terminar | Resposta atrasada não altera outro painel nem reexibe dados obsoletos | Vídeo/log sem tokens |
| H05 | Abrir Usuários e vínculos; pesquisar nome, e-mail, instituição e perfil | Dados correspondem à API autorizada; sem cadastros fictícios | Captura |
| H06 | Alternar rapidamente entre módulos durante consulta e simular erro de rede | Não sobrescreve conteúdo de outra área; falha é comunicada | Captura |
| H07 | Acessar com conta ALFA, BETA e sem sessão | Nenhuma conta não autorizada obtém dados globais | HTTP status sanitizado |
| H08 | Verificar cinco módulos restantes | Identificados explicitamente como não integrados; sem ações fictícias | Capturas |
| H09 | Comparar com REV.33 aprovada, em desktop e celular | Documentar diferenças de navegação, tipografia, layout e funções; não aprovar equivalência sem análise | Comparativo |
| H10 | Inspecionar rede e console | Nenhum token nos logs; nenhuma chamada ao Neon de produção; sem erros inesperados | Log sanitizado |

## Critérios de bloqueio para promoção
1. Os cinco módulos informativos não são funcionalmente equivalentes a módulos operacionais.
2. A leitura da API por si só não demonstra fluxos de criação, edição, permissões e auditoria.
3. Testes automatizados e Preview Ready não substituem a homologação com usuário real.
4. Não aprovar merge até conclusão registrada dos itens H01–H10 e autorização explícita do responsável.

## Registro
- Data da execução:
- URL e commit do Preview:
- Responsável:
- Itens aprovados:
- Itens reprovados:
- Evidências:
- Decisão: **PENDENTE DE HOMOLOGAÇÃO**
