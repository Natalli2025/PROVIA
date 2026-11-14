# REV.34 — preparação do Preview isolado

Estado: alterações locais; sem deploy ou mudança de variáveis remotas. Branch Git destinada ao Preview: `rev34-modularizacao-validacao`.

## Configuração obrigatória

| Variável | Valor ou origem |
| --- | --- |
| PROVIA_ENV | `develop-rev34` |
| PROVIA_NEON_BRANCH_ID | `br-lively-cloud-b53hds9q` |
| NEON_AUTH_BASE_URL | `https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth` |
| DATABASE_URL | Segredo da filha, banco neondb, papel provia_backend, host ep-spring-dew-b5fekedu.c-7.us-east-2.aws.neon.tech e sslmode=require ou verify-full |
| PROVIA_AUTH_JWKS_URL | NEON_AUTH_BASE_URL + `/.well-known/jwks.json` |
| PROVIA_AUTH_ISSUER | Confirmar por login real; sem valor presumido |
| PROVIA_AUTH_AUDIENCE | Confirmar por login real; sem valor presumido |

Configurar apenas Preview e apenas a branch Git indicada. Não adicionar nem sobrescrever valores de Production ou develop-rev33.

O build exige ambiente REV.34 e URL Auth compatível com a filha. Somente a URL pública é compilada no bundle. Configuração ausente/incompatível interrompe o build. Não usar o bundle versionado como prova do ambiente de um deployment: executar o build em cada Preview.

## Proteções implementadas

- APIs de sessão e perfil compartilham verificação JWT EdDSA com issuer, audience, exp e sub obrigatórios.
- Perfil consulta banco somente após validação da configuração de isolamento e do token.
- Banco aceita somente endpoints explicitamente inventariados, usuário provia_backend, banco neondb e TLS obrigatório. Parâmetros que poderiam trocar host, usuário ou banco são rejeitados.
- Produção é recusada pelo perfil REV.34. Nenhum fallback de Auth para REV.33.
- Rotas de demandas permanecem desativadas até homologação de autorização e RLS.

## Validação pendente

Testes locais usam chaves Ed25519 efêmeras para verificar assinatura real, expiração, issuer e audience. Não são tokens emitidos pelo Neon. Ainda falta login real em conta de homologação, sessão após recarga, logout e autorização ALFA/BETA.

Antes do Preview: confirmar grants efetivos do papel de conexão, registrar a origem exata do Preview no Auth da filha e confirmar claims de um token real sem imprimir senha/token. Não usar provia_backend_login (BYPASSRLS). Não remover o schema neon_auth da mãe nem o backup da filha.

Para validar build localmente, definir apenas as três primeiras variáveis da tabela no processo e executar `npm run build`. Não é necessário fornecer DATABASE_URL ou credenciais para compilar o frontend.

Para voltar atrás localmente, usar as cópias dos arquivos originais salvas na pasta `rev34-original` do workspace de análise, preservando qualquer alteração posterior. Não executar reset ou checkout destrutivo. Nenhum commit ou push foi realizado por esta preparação.
