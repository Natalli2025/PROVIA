# REV34 — Validação adicional: contratos e concorrência

Ambiente SQL: branch temporária Neon `br-odd-frost-b55z7bd1`; nenhum deploy ou mudança na homologação principal.

## Testes estáticos Node.js
Executado `node --test tests/rev34-demandas-sql-contract.test.js` em ambiente local Node v22.16.0, a partir do conteúdo dos arquivos da branch de implementação. Resultado: **5 testes aprovados, 0 falhas**. Isso **não** significa suíte completa `npm test` nem CI aprovado.

## Concorrência SQL
Fixture criada em transação com vínculo temporário de coordenador ALFA e demanda `460e69a7-713d-44e8-b5db-d302de714389`. Duas chamadas concorrentes para `RECEBIDA -> EM_TRIAGEM`: uma retornou UUID e outra SQLSTATE 40001 (conflito). Consulta imediata após as chamadas retornou status EM_TRIAGEM, dois registros históricos e um período aberto.

## Limitação importante
Consulta posterior não encontrou a demanda; comandos de limpeza afetaram zero registros. Isso impede declarar persistência durável entre sessões ou teste com bloqueios sincronizados aprovado. Necessário investigar ciclo de vida/semântica transacional das conexões Neon e repetir com duas conexões explícitas controladas. Teste HTTP/JWT e CI completo também pendentes.

**Parecer:** contratos estáticos aprovados; concorrência observada favorável, porém persistência entre sessões não concluída; NÃO aprovar migration em homologação.
