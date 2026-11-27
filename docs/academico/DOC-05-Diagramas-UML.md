# PROVIA — Diagramas UML

Estado: minuta inicial para revisão — 27/11/2026.

Modelo conceitual preliminar:
```mermaid
flowchart LR
O[Organização externa] --> D[Demanda]
D --> C[Triagem da coordenação]
C --> P[Projeto]
A[Aluno] --> P
F[Professor] --> P
P --> T[Atividades e entregas]
```
Elaborar casos de uso, classes, sequência e atividades após confirmar contratos e relacionamentos. O fluxo acima não constitui diagrama UML formal.

Fonte de referência: [Plano técnico REV.34](../REV34-PLANO-TECNICO.md). A implementação atual e a conformidade acadêmica exigem validação.
