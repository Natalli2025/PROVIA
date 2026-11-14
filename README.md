# PROVIA — REV.34

Plataforma de Gestão de Projetos Interdisciplinares. Desenvolvimento isolado na branch `rev34-modularizacao-validacao`; não promover para produção sem homologação.

- [Estado da integração e pendências](docs/REV34-STATUS-INTEGRACAO.md)
- [Configuração de Preview e autenticação](docs/REV34-AUTH-PREVIEW-CONFIG.md)
- [Contrato REST de demandas](docs/REV34-API-DEMANDAS.md)
- [Validação RLS](docs/REV34-DEMANDAS-RLS-VALIDACAO.md)
- [Armazenamento de arquivos](docs/REV34-STORAGE-R2.md)

Testes locais: `npm ci` e `npm test`. Build: definir PROVIA_ENV=develop-rev34, PROVIA_NEON_BRANCH_ID=br-lively-cloud-b53hds9q e NEON_AUTH_BASE_URL da homologação; executar `npm run build`. Somente a URL pública validada do Auth entra no bundle.

Segredos ficam nas variáveis de ambiente do servidor. Não versionar arquivos .env, tokens ou chaves. Testes SQL de integração devem ser executados somente na branch temporária explicitamente indicada, nunca em produção.
