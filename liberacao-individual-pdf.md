# Plano: Liberação Individual de Requerimento Digital e Geração de PDF Individual

## 1. Objetivo
Permitir que o administrador/operador em `RequerimentosAdmin.jsx` (com apoio de `GestaoJanelasRequerimentoPanel.jsx`) realize:
1. **Liberação individual** de preenchimento do Requerimento Digital para um militar específico em um mês de referência (mesmo quando a janela geral estiver encerrada ou fora do prazo global).
2. **Geração/download do PDF individual ou em lote** dos Requerimentos Digitais assinados diretamente na tela administrativa (`RequerimentosAdmin.jsx`), reutilizando `gerarPdfRequerimento.js` (download individual por militar ou download de todos os requerimentos assinados do mês de referência de uma vez).

---

## 2. Arquitetura e Alterações Planejadas

### Fase 1 — Banco de Dados (Migration `008_liberacao_individual_requerimento.sql`)
- Criar tabela `JANELA_REQUERIMENTO_EXCECAO` (ou `LIBERACAO_INDIVIDUAL_REQUERIMENTO`):
  - `id_liberacao` (SERIAL PRIMARY KEY)
  - `mes_referencia` (`VARCHAR(7)` NOT NULL)
  - `id_militar` (`INTEGER` NOT NULL REFERENCES `EFETIVO(id_militar)`)
  - `data_abertura` (`TIMESTAMPTZ` NOT NULL)
  - `data_fechamento` (`TIMESTAMPTZ` NOT NULL)
  - `status` (`VARCHAR(20)` DEFAULT `'ABERTA'`) — `'ABERTA'` | `'ENCERRADA'`
  - `motivo` (`TEXT`)
  - `id_usuario_liberacao` (`INTEGER` REFERENCES `users(id)`)
  - `criado_em` (`TIMESTAMPTZ` DEFAULT `NOW()`)
  - Constraint única `(mes_referencia, id_militar)` para permitir upsert/reabertura limpa.

### Fase 2 — Backend (`requerimentoDigitalController.js` & `requerimentoDigitalRoutes.js`)
1. **Novos Endpoints Admin:**
   - `GET /api/requerimentos/janelas/:mes_referencia/excecoes` — Lista liberações individuais do mês.
   - `PUT /api/requerimentos/janelas/:mes_referencia/excecoes` — Cria/atualiza liberação individual (`id_militar`, `data_abertura`, `data_fechamento`, `status`, `motivo`).
   - `DELETE /api/requerimentos/janelas/:mes_referencia/excecoes/:id_militar` — Revoga/encerra liberação individual.
   - `GET /api/requerimentos/assinaturas/:id_militar/:mes_referencia/pdf-dados` — Retorna o `snapshot_documento`, assinatura vigente e códigos de verificação do militar para geração do PDF no painel Admin.
   - `GET /api/requerimentos/assinaturas/:mes_referencia/pdfs-lote` — Retorna a lista de todas as assinaturas vigentes do mês de referência (com `snapshot_documento` e metadados) para geração/download em lote no painel Admin.
2. **Regra de Negócio em `obterMeuRequerimento` e `assinarRequerimento`:**
   - Ao validar se a janela do mês está aberta para o militar, verificar primeiro a janela global; se estiver fechada/encerrada, consultar `LIBERACAO_INDIVIDUAL_REQUERIMENTO` para `(mes_referencia, id_militar)` com `status = 'ABERTA'` e `NOW() BETWEEN data_abertura AND data_fechamento`.

### Fase 3 — Frontend (`api.js`, `GestaoJanelasRequerimentoPanel.jsx`, `RequerimentosAdmin.jsx`)
1. **`frontend/src/services/api.js`:**
   - Adicionar métodos em `requerimentoDigitalApi`: `listarLiberacoesIndividuais`, `salvarLiberacaoIndividual`, `revogarLiberacaoIndividual`, `obterDadosPdfMilitar`, `obterDadosPdfsLote`.
2. **`GestaoJanelasRequerimentoPanel.jsx`:**
   - Adicionar seção/modal **"Liberação Individual por Militar"** vinculada ao mês de referência selecionado (busca de militar por nome/matrícula/CPF, prazo de abertura/fechamento, motivo e tabela de exceções ativas com botão Encerrar/Reabrir).
3. **`RequerimentosAdmin.jsx`:**
   - Na listagem de requerimentos/militares, adicionar botão **"PDF Digital"** por militar (quando houver assinatura digital vigente no mês), chamando `obterDadosPdfMilitar` e gerando o PDF oficial via `gerarPdfRequerimento.js`.
   - No cabeçalho/barra de ações de `RequerimentosAdmin.jsx`, adicionar botão **"Baixar Todos os PDFs Assinados"** para o mês de referência selecionado, que consulta `obterDadosPdfsLote`, gera os PDFs individuais via `gerarPdfRequerimento.js` e empacota todos em um arquivo `.zip` (via `jszip`) ou dispara o download em lote com barra de progresso.

### Fase 4 — Testes e Validação
- **Backend:** Criar testes unitários em `backend/tests/liberacaoIndividual.test.js` cobrindo:
  - Liberação individual permitindo assinatura mesmo com janela global encerrada.
  - Bloqueio após expiração do prazo individual.
  - Retorno de dados para geração de PDF individual.
- **Execução:** `npm test --prefix backend` e validação de build do frontend.
