# PROVIA REV.34 — integração Neon Auth (homologação)

## Estado verificado

- Branch Neon de homologação: `br-lively-cloud-b53hds9q` (não é a `develop-rev34`).
- `better_auth` provisionado e consultável.
- 3 usuários e 3 contas migrados; 3 vínculos em `provia.usuarios` íntegros; FK `usuarios_auth_id_fk` restaurada.
- Sessões antigas não foram restauradas.
- O login real ainda não foi homologado.

## Configuração isolada

Neon Auth de homologação: `https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth`.

O código do navegador lê `window.PROVIA_AUTH_BASE_URL`, que deve ser injetado pela página **antes** de carregar `js/neon-auth.bundle.js`. Ausência da configuração provoca falha fechada. Não usar a URL REV.33 como fallback.

O backend usa `PROVIA_AUTH_ISSUER`, `PROVIA_AUTH_AUDIENCE` e `PROVIA_AUTH_JWKS_URL` definidos por ambiente. O issuer/audience devem ser confirmados por um JWT real emitido pelo Neon antes de habilitar rotas protegidas. A URL JWKS de homologação é `https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth/.well-known/jwks.json`.

A conexão `DATABASE_URL` deve apontar exclusivamente para a branch correspondente ao ambiente. O guard `rev34-environment.js` ainda exige a branch original `br-wandering-rain-b555ej81` e não permite usar a homologação sem ajuste explícito; não alterar a produção para contornar o guard.

## Bloqueios remanescentes

1. Integrar a injeção de `window.PROVIA_AUTH_BASE_URL` na página que carrega o bundle, em um preview isolado.
2. Confirmar claims `iss`, `aud` e algoritmo de um JWT real (sem registrar o token).
3. Testar login e reset de senha; apenas 1 das 3 contas migradas tinha hash de senha armazenado.
4. Configurar `DATABASE_URL` e URLs de autenticação no preview Vercel da branch correta; a integração Vercel não tem acesso ao projeto nesta sessão.
5. Executar testes automatizados e E2E; não habilitar `api/v1/demandas.js` antes de RLS e autorização homologadas.

**Não executar** exclusão do schema de autenticação na REV.34 original, nem apontar a REV.34 para a REV.33. Nenhuma alteração em produção.
