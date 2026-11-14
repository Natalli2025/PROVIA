# API de leitura de demandas — REV.34

Somente Preview da branch `rev34-modularizacao-validacao`, banco de homologação `br-lively-cloud-b53hds9q`. A migration `rev34-demandas-select-rls.sql` foi aplicada nesse banco após validação em branch temporária.

## Contrato

`GET /api/v1/demandas?instituicao_id=<UUID>&limit=25&offset=0`

Detalhe: adicionar `demanda_id=<UUID>`.

Header obrigatório: `Authorization: Bearer <token de usuário Neon Auth>`.

Resposta de lista: `{ok:true,demandas:[],paginacao:{limit:25,offset:0,retornados:0}}`. `retornados` é o tamanho desta página, não o total no banco. Limite de 1 a 100; offset de 0 a 1000000. Campos desconhecidos ou repetidos são recusados.

## Autorização

A API valida o ambiente, a assinatura do token e os parâmetros antes de conectar. Usa transação READ ONLY, SET LOCAL ROLE provia_api e identidade extraída do JWT verificado. Consulta vínculo ativo ou administração global antes de consultar demandas. A RLS restringe novamente cada registro. ID de usuário, papel ou organização informado pelo cliente não é aceito como identidade.

- Administrador global ativo: consulta administrativa no escopo solicitado.
- Administrador institucional e coordenador: demandas da instituição responsável com vínculo ativo.
- Professor e aluno: próprias demandas na instituição responsável com vínculo ativo.
- Organização externa sem vínculo institucional: acesso recusado nesta API institucional. Portal de próprias demandas externas ainda não implementado.

| HTTP | Situação |
| --- | --- |
| 200 | Lista/detalhe autorizado |
| 400 | UUID, paginação ou parâmetros inválidos |
| 401 | Token ausente, inválido ou expirado |
| 403 | Sem vínculo ativo no escopo |
| 404 | Demanda ausente ou invisível sob RLS |
| 405 | Método de escrita ou outro método não suportado |
| 503 | Ambiente, configuração ou consulta indisponível |

Ativação somente com `PROVIA_DEMANDAS_READ_ENABLED=true` no Preview da branch. Sem a variável, retorna 503. Não publicar essa configuração em Production. POST, PUT, PATCH e DELETE permanecem indisponíveis.

## Evidências e limites

79 testes locais, incluindo transação, recusa cross-tenant, paginação, rollback e JWT com assinatura real gerada para testes. A matriz SQL temporária cobre 12 contextos. Esses testes não substituem login real de todos os perfis. Não foram inseridas demandas de teste no banco de homologação: lista vazia é esperada até existirem dados autorizados.
