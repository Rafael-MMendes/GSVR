# Plano: Alinhamento de Inserção do Requerimento Digital com a Regra de Importação (Mês de Referência)

## 1. Objetivo
Garantir que o preenchimento e a assinatura do **Requerimento Digital** (`MeuRequerimentoPanel.jsx` + `RequerimentosAdmin.jsx` + `requerimentoDigitalController.js`) sigam exatamente as mesmas regras de negócio da importação de requerimentos em PDF ao persistir os registros no banco de dados (`REQUERIMENTOS` e `DISPONIBILIDADE_REQUERIMENTO`) para o mês de referência (`YYYY-MM`).

## 2. Análise do Cenário Atual
- O requerimento do militar é preenchido abrangendo o **mês de referência completo** (dias `01` a `28/29/30/31`).
- Cada mês de referência é fragmentado em **2 ciclos operacionais** vinculados na `JANELA_REQUERIMENTO`:
  - **Ciclo Anterior (`id_ciclo_anterior`)**: dias `01` a `15` (ou até `dia_inicio - 1`).
  - **Ciclo Corrente (`id_ciclo_corrente`)**: dias `16` a `31` (ou a partir de `dia_inicio`).
- Na tabela `REQUERIMENTOS`, há vínculo por `(id_militar, id_ciclo)` com `mes_referencia`, `origem_cadastro` (`PORTAL_WEB`, `PDF` ou `MISTO`), `numero_requerimento` e `concorre_motorista`.
- Na tabela `DISPONIBILIDADE_REQUERIMENTO`, cada célula marcada (`X` = disponibilidade voluntária, `S` = serviço ordinário) é persistida com `ON CONFLICT (id_requerimento, dia_mes, horario_turno)`.

## 3. Pontos de Alinhamento e Melhorias Planejadas

### Fase 1 — Auditoria e Padronização da Regra de Insert (Backend)
- **Arquivo:** `backend/controllers/requerimentoDigitalController.js`
- **Ações:**
  1. Garantir transação atômica (`BEGIN` / `COMMIT` / `ROLLBACK`) em `assinarRequerimento` ao inserir/atualizar `REQUERIMENTOS`, `DISPONIBILIDADE_REQUERIMENTO` e `ASSINATURAS_REQUERIMENTO`.
  2. Validar que a fragmentação via `CycleEngine.getSegmento(diaNum)` utilize o `dia_inicio` dinâmico configurado no banco (`CycleEngine.fromDatabase(db)`), idêntico à importação de PDF.
  3. Garantir que, se o militar já possuir requerimento no ciclo vindo de `PDF`, a atualização pelo Portal Web preserve marcações de outros dias fora do mês de referência e atualize `origem_cadastro` para `MISTO`.
  4. Assegurar preenchimento consistente de `mes_referencia`, `concorre_motorista` e `id_usuario_criacao` no `INSERT INTO REQUERIMENTOS`.

### Fase 2 — Sincronização Frontend (`MeuRequerimentoPanel.jsx` e `RequerimentosAdmin.jsx`)
- **Arquivos:** `frontend/src/components/MeuRequerimentoPanel.jsx`, `frontend/src/components/RequerimentosAdmin.jsx`
- **Ações:**
  1. Exibir claramente na grade do militar a separação/vínculo dos dois ciclos que compõem o mês de referência.
  2. Em `RequerimentosAdmin.jsx`, garantir que a listagem e o encerramento da janela reflitam corretamente os requerimentos inseridos tanto via Portal Web quanto via importação PDF.

### Fase 3 — Testes e Verificação
- **Arquivos:** `backend/tests/requerimentoDigital.test.js`
- **Ações:**
  1. Cobrir cenário de insert mensal fragmentado em 2 ciclos (dias 01–15 e 16–31).
  2. Cobrir cenário de conflito/mesclagem (`PDF` + `PORTAL_WEB` → `MISTO`) sem perder dados de outro mês dentro do mesmo ciclo.
  3. Executar `npm test --prefix backend` e validar build do frontend.
