# REV.34 — preparação do Preview isolado

Estado: configuração aplicada no Preview isolado. Branch Git: `rev34-modularizacao-validacao`. Ver docs/REV34-STATUS-INTEGRACAO.md para evidências e pendências.

## Configuração obrigatória

| Variável | Valor ou origem |
| --- | --- |
| PROVIA_ENV | `develop-rev34` |
| PROVIA_NEON_BRANCH_ID | `br-lively-cloud-b53hds9q` |
| NEON_AUTH_BASE_URL | `https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth` |
| DATABASE_URL | Segredo da filha, banco neondb, papel provia_backend, host ep-spring-dew-b5fekedu.c-7.us-east-2.aws.neon.tech e sslmode=require ou verify-full |
| PROVIA_AUTH_JWKS_URL | NEON_AUTH_BASE_URL + `/.well-known/jwks.json` |
| PROVIA_AUTH_ISSUER | URL completa NEON_AUTH_BASE_URL |
| PROVIA_AUTH_ISSUER_ALT | Origem HTTPS da mesma URL (sem /neondb/auth) |
| PROVIA_AUTH_AUDIENCE | Origem HTTPS da mesma URL |
| PROVIA_DEMANDAS_READ_ENABLED | true exclusivamente no Preview REV.34, após migration RLS |

Configurar apenas Preview e apenas a branch Git indicada. Não adicionar nem sobrescrever valores de Production ou develop-rev33.

O build exige ambiente REV.34 e URL Auth compatível com a filha. Somente a URL pública é compilada no bundle. Configuração ausente/incompatível interrompe o build. Não usar o bundle versionado como prova do ambiente de um deployment: executar o build em cada Preview.

## Proteções implementadas

- APIs de sessão e perfil compartilham verificação JWT EdDSA com issuer, audience, exp e sub obrigatórios.
- Perfil consulta banco somente após validação da configuração de isolamento e do token.
- Banco aceita somente endpoints explicitamente inventariados, usuário provia_backend, banco neondb e TLS obrigatório. Parâmetros que poderiam trocar host, usuário ou banco são rejeitados.
- Produção é recusada pelo perfil REV.34. Nenhum fallback de Auth para REV.33.
- Demandas: somente GET sob RLS e flag explícita; escrita permanece desativada.

## Validação pendente

Testes locais usam chaves Ed25519 efêmeras para verificar assinatura real, expiração, issuer e audience. Login real, Administração Global, logout e sessão após F5 foram demonstrados/confirmados pelo usuário. Login de cada perfil não administrador ainda não foi confirmado. ALFA/BETA e demais perfis foram validados via SQL na branch temporária.

Grants efetivos do papel de conexão e origem exata do Preview foram verificados/configurados. Não usar provia_backend_login (BYPASSRLS). Não remover o schema neon_auth da mãe nem o backup da filha.

Para validar build localmente, definir apenas as três primeiras variáveis da tabela no processo e executar `npm run build`. Não é necessário fornecer DATABASE_URL ou credenciais para compilar o frontend.

Para voltar atrás localmente, usar as cópias dos arquivos originais salvas na pasta `rev34-original` do workspace de análise, preservando qualquer alteração posterior. Não executar reset ou checkout destrutivo. Nenhum commit ou push foi realizado por esta preparação.
