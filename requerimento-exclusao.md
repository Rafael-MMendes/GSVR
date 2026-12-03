# Plano: Requerimento Digital de Exclusão de Disponibilidade no SVR (Desistência `D`)

## 1. Visão Geral (Overview)

Implementar o fluxo de **Requerimento Digital de Exclusão de Disponibilidade** no GSVR, permitindo que o militar que anteriormente se voluntariou para o Serviço Voluntário Remunerado (via Requerimento de Inclusão no Portal Web ou PDF) manifeste formalmente a desistência de dias específicos.

Os dias desmarcados passam a ser registrados e exibidos na grade de disponibilidade com **fundo/destaque em vermelho e a letra `D` (Desistência)**, mediante preenchimento obrigatório do **motivo da desistência** e assinatura eletrônica com geração de número único e PDF oficial de Exclusão.

- **Tipo de Projeto:** `WEB` (Full-stack: PostgreSQL + Node.js/Express + React/Vite)

### Regras de Negócio Confirmadas
1. **Disponibilidade de Emissão:** O militar pode emitir um Requerimento de Exclusão **a qualquer momento para dias futuros**, independentemente de a janela de inclusão do mês de referência estar aberta ou fechada.
2. **Elegibilidade dos Dias para Exclusão:**
   - Apenas dias em que o militar estava anteriormente marcado como voluntário/disponível (`X`) e que sejam **datas futuras** podem ser selecionados para desistência (`D`).
   - **Bloqueio em dias já escalados:** Se o militar já estiver escalado em uma guarnição/escala para aquela data, o sistema **bloqueia** a marcação de `D` nesse dia e exibe aviso orientando-o a tratar diretamente com a administração.
3. **Representação Visual na Grade (`D` em Vermelho):**
   - Os dias objeto de desistência ficam marcados na cor **vermelha** com a letra **`D`** na grade de disponibilidade (em `MinhasEscalas.jsx`, `RelatorioIndividual.jsx`, `RequerimentosAdmin.jsx` e no PDF de Exclusão).
   - Os dias marcados como `D` tornam o militar **inelegível** para alocação em escalas (`AdminDashboardV2.jsx` / `ScaleOptimizationService.js`), preservando intactos os demais dias `X` não desmarcados.
4. **Motivo da Desistência (Obrigatório):**
   - Campo de texto livre obrigatório (`motivo_desistencia`) com validação de tamanho mínimo (mínimo de 10 caracteres, sem espaços vazios), persistido no banco de dados e impresso no PDF oficial.
5. **Rito Jurídico e PDF Oficial de Exclusão:**
   - Segue o mesmo padrão do Requerimento de Inclusão: reautenticação com **senha do militar**, aceite de declaração, geração de **número único** (`numero_requerimento`), **hash SHA-256** + `codigo_verificador` + `codigo_crc` + snapshot imutável em `ASSINATURAS_REQUERIMENTO` e exportação de **PDF oficial de Exclusão** com Brasão de Alagoas, dados do militar, Comandante do Batalhão, grade com os dias `D`, motivo da desistência e QR Code de verificação pública.

---

## 2. Critérios de Sucesso (Success Criteria)

- [ ] Militar consegue abrir a aba/modo **Requerimento de Exclusão** em `MinhasEscalas.jsx` mesmo com a janela de inclusão encerrada.
- [ ] Apenas dias futuros previamente marcados como `X` (e não escalados) podem ser alternados para `D` (vermelho); dias já escalados exibem bloqueio e aviso claro.
- [ ] Não é possível assinar sem informar `motivo_desistencia` com pelo menos 10 caracteres e confirmar a senha.
- [ ] Após assinatura, o banco atualiza os dias desmarcados para status `D` nos ciclos correspondentes (`CycleEngine`), registra a assinatura e o motivo em `ASSINATURAS_REQUERIMENTO` / `REQUERIMENTOS` e torna o militar inelegível para esses dias na montagem de escala.
- [ ] A grade de disponibilidade exibe `D` em vermelho em todas as telas (`MinhasEscalas.jsx`, `RelatorioIndividual.jsx`, `RequerimentosAdmin.jsx`) e o PDF oficial de Exclusão é gerado com QR Code validável na rota pública.

---

## 3. Stack Tecnológica

- **Banco de Dados:** PostgreSQL (migração SQL idempotente `006_requerimento_exclusao.sql`)
- **Backend:** Node.js + Express (`CycleEngine.js`, serviço de assinatura eletrônica, controller/rotas de requerimento digital)
- **Frontend:** React + Vite + Tailwind CSS + `jsPDF` (grade de disponibilidade, painel do militar, painel admin e gerador de PDF)
- **Testes:** `node --test` (backend) + `vite build` (frontend)

---

## 4. Estrutura de Arquivos Afetados

```text
backend/
├── migrations/
│   └── 006_requerimento_exclusao.sql          # Novo: tipo_requerimento, motivo_desistencia, suporte ao status 'D'
├── services/
│   ├── AssinaturaRequerimentoServico.js       # Atualizar: suportar tipo 'EXCLUSAO' e motivo_desistencia no snapshot
│   └── ScaleOptimizationService.js            # Verificar/Atualizar: garantir exclusão de dias com status 'D'
├── controllers/
│   └── requerimentoDigitalController.js       # Atualizar: endpoints de status de exclusão e assinatura de exclusão
├── routes/
│   └── requerimentoDigitalRoutes.js           # Atualizar: POST /api/meu-requerimento/:mes_referencia/exclusao/assinar
└── tests/
    └── requerimentoExclusao.test.js           # Novo: testes unitários/integração das regras de desistência

frontend/src/
├── components/
│   ├── AvailabilityGridCard.jsx               # Atualizar: estilo vermelho + letra 'D' e modo de exclusão com bloqueio de dias escalados
│   ├── MeuRequerimentoPanel.jsx               # Atualizar: alternância Inclusão / Exclusão, campo motivo_desistencia e assinatura
│   ├── RelatorioIndividual.jsx                # Atualizar: exibir 'D' em vermelho na grade e legenda
│   ├── RequerimentosAdmin.jsx                 # Atualizar: selo de tipo (Inclusão / Exclusão), motivo e download do PDF de Exclusão
│   └── AdminDashboardV2.jsx                   # Verificar: não listar militar como elegível em dias com status 'D'
└── utils/
    └── gerarPdfRequerimento.js                # Atualizar: template oficial de PDF para Requerimento de Exclusão (com motivo e dias D)
```

---

## 5. Breakdown de Tarefas e Agentes

| ID | Tarefa | Agente | Skill | Prioridade | Dependências | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T1** | Criar migração `006_requerimento_exclusao.sql` adicionando `tipo_requerimento` (`'INCLUSAO'` / `'EXCLUSAO'`), `motivo_desistencia` (`TEXT`) em `REQUERIMENTOS` / `ASSINATURAS_REQUERIMENTO` e garantindo suporte ao status `'D'` em `DISPONIBILIDADE_REQUERIMENTO` | `database-architect` | `database-design` | P0 | — | Schema atual → Migração SQL idempotente aplicada sem perda de dados → Validar constraints e colunas no PostgreSQL |
| **T2** | Estender `AssinaturaRequerimentoServico.js` para gerar número único, snapshot canônico e hash SHA-256 para `tipo_requerimento = 'EXCLUSAO'` incluindo `dias_desistencia` e `motivo_desistencia` | `backend-specialist` | `clean-code` | P1 | T1 | Serviço de assinatura atual → Suporte a assinatura de exclusão + verificação pública retornando tipo e motivo → Teste unitário de integridade do hash |
| **T3** | Implementar endpoints de Exclusão em `requerimentoDigitalController.js` e `requerimentoDigitalRoutes.js`: consultar dias `X` futuros e dias já escalados do militar no mês, validar bloqueio de dias passados/escalados e `motivo_desistencia` (>= 10 chars), fragmentar via `CycleEngine` atualizando para `'D'` nos ciclos correspondentes | `backend-specialist` | `api-patterns` | P1 | T1, T2 | Controller atual + tabelas de escalas/guarnições → Endpoints `GET` (dias elegíveis/escalados) e `POST /api/meu-requerimento/:mes_referencia/exclusao/assinar` → Validar bloqueio 400/409 em dias escalados ou motivo curto |
| **T4** | Garantir que consultas de elegibilidade para escala (`ScaleOptimizationService.js` e rotas de `AdminDashboardV2`) tratem estritamente status `'D'` como indisponível/inelegível | `backend-specialist` | `clean-code` | P1 | T1 | Queries de elegibilidade atuais → Filtro explícito ignorando status `'D'` (aceitando apenas `'X'`) → Confirmar que militar desistente não aparece como elegível no dia `D` |
| **T5** | Atualizar `AvailabilityGridCard.jsx` para renderizar status `'D'` em **vermelho** com a letra **`D`**, adicionar legenda e suportar `modoExclusao` (clique alterna `X` ↔ `D` apenas em dias futuros não escalados, com tooltip/bloqueio visual nos dias já escalados) | `frontend-specialist` | `frontend-design` | P2 | — | Componente de grade atual → Suporte visual a `D` vermelho + modo exclusão com bloqueio de dias escalados → Verificar visual em `MinhasEscalas.jsx` e `RelatorioIndividual.jsx` |
| **T6** | Atualizar `MeuRequerimentoPanel.jsx` (em `MinhasEscalas.jsx`) para incluir o fluxo de **Requerimento de Exclusão** (acessível mesmo com janela fechada), texto oficial de desistência, campo obrigatório `motivo_desistencia` (mín. 10 caracteres), modal de assinatura com senha e botão de exportar PDF | `frontend-specialist` | `frontend-architecture` | P2 | T3, T5 | Painel atual → Fluxo completo de seleção de dias `D`, preenchimento de motivo, assinatura e histórico de exclusões → Testar envio válido, motivo vazio e clique em dia escalado |
| **T7** | Atualizar `gerarPdfRequerimento.js` para gerar o **PDF Oficial de Exclusão de Disponibilidade** (Brasão de Alagoas, Assunto *Exclusão de Disponibilidade no SVR*, grade com dias `D` destacados em vermelho, seção *Motivo da Desistência* e quadro de assinatura eletrônica + QR Code) | `frontend-specialist` | `clean-code` | P2 | T2, T5 | Gerador PDF atual → Layout A4 específico para `tipo_requerimento = 'EXCLUSAO'` → Exportar PDF e validar texto, grade vermelha `D`, motivo e QR Code |
| **T8** | Atualizar `RelatorioIndividual.jsx` e `RequerimentosAdmin.jsx` para exibir `D` em vermelho na grade, identificar requerimentos de **Exclusão** (selo + motivo da desistência) e permitir baixar o PDF de Exclusão assinado | `frontend-specialist` | `frontend-architecture` | P2 | T3, T5, T7 | Telas administrativas atuais → Visibilidade completa das desistências para operadores → Verificar listagem, selo, motivo e download do PDF |
| **T9** | Criar suite de testes `backend/tests/requerimentoExclusao.test.js` cobrindo: emissão com janela fechada, bloqueio de dia passado, bloqueio de dia já escalado, validação de motivo (< 10 chars), atualização para `D` nos 2 ciclos e inelegibilidade na escala | `test-engineer` | `testing-patterns` | P3 | T3, T4 | Regras T1–T4 → Suite automatizada completa → `node --test backend/tests/requerimentoExclusao.test.js` 100% verde |

---

## 6. Grafo de Dependências

```text
T1 (Migração 006)
 ├──► T2 (Serviço Assinatura Exclusão) ──► T3 (Controller/Rotas Exclusão) ──► T6 (MeuRequerimentoPanel)
 │                                     │                                  ├──► T8 (RelatorioIndividual + RequerimentosAdmin)
 │                                     │                                  └──► T9 (Testes Backend)
 │                                     └──► T7 (PDF Oficial de Exclusão) ────► T8
 └──► T4 (Inelegibilidade na Escala) ────────────────────────────────────────► T9

T5 (AvailabilityGridCard: 'D' vermelho + modo exclusão) ──► T6, T7, T8
                                                             └──► Phase X (Verificação Final)
```

---

## 7. Phase X — Checklist de Verificação Final

- [ ] **Emissão Fora da Janela:** Militar consegue emitir Requerimento de Exclusão para dias futuros mesmo com a janela de inclusão do mês fechada.
- [ ] **Bloqueio de Dia Escalado:** Tentar marcar `D` em um dia onde o militar já está escalado é bloqueado no frontend e na API com aviso claro.
- [ ] **Motivo Obrigatório:** Envio sem motivo ou com menos de 10 caracteres é rejeitado no frontend e no backend.
- [ ] **Visual Grade (`D` em Vermelho):** Dias desistidos aparecem em vermelho com a letra `D` em `MinhasEscalas.jsx`, `RelatorioIndividual.jsx`, `RequerimentosAdmin.jsx` e no PDF.
- [ ] **Elegibilidade na Escala:** Militar com dia marcado como `D` não aparece como elegível naquela data em `AdminDashboardV2.jsx`, mantendo elegibilidade nos demais dias `X`.
- [ ] **PDF e Verificação Pública:** PDF oficial de Exclusão exibe o motivo da desistência, os dias `D` e QR Code válido na consulta pública.
- [ ] **Testes e Build:**
  - `node --test backend/tests/*.test.js` → 100% verde
  - `npx vite build` (em `frontend/`) → sem erros
  - `python .agents/skills/vulnerability-scanner/scripts/security_scan.py .` → sem vulnerabilidades críticas
