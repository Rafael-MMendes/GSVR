# Plano: Integração do Swagger / OpenAPI 3.0 ao GSVR

## 1. Visão Geral (Overview)

Integrar o **Swagger UI** com especificação **OpenAPI 3.0.3** modular ao backend Express do GSVR, documentando todos os **15 módulos de rotas** da API com suporte nativo a autenticação **Bearer JWT** (botão *Authorize*), exportação do contrato JSON (`/api/docs.json`) e controle de acesso seguro para produção.

- **Tipo de Projeto:** `BACKEND` (Node.js + Express 5 + `swagger-ui-express` + OpenAPI 3.0.3)

### Decisões Confirmadas
1. **Controle de Acesso em Produção:** O Swagger UI (`/api/docs`) e o JSON (`/api/docs.json`) serão protegidos:
   - Habilitados quando `NODE_ENV !== 'production'` **ou** `ENABLE_SWAGGER=true`.
   - Em produção com `ENABLE_SWAGGER=true`, exigir autenticação válida com perfil `SUPERUSER` ou `ADMIN` (ou via token/cookie) para evitar exposição pública da superfície da API.
2. **Escopo Completo:** Cobertura dos **15 módulos de rotas** de `backend/routes/` (`auth`, `user`, `rbac`, `efetivo`, `opm`, `ciclo`, `requerimentoDigital`, `volunteer`, `schedule`, `mySchedules`, `servico`, `financeiro`, `report`, `import`, `admin`), com botão **Authorize (Bearer JWT)** e endpoint `/api/docs.json`.
3. **Especificação Modular:** Uso de `swagger-ui-express` com especificação OpenAPI 3.0.3 organizada em módulos JS dentro de `backend/docs/openapi/` (schemas compartilhados + paths agrupados por domínio), mantendo os arquivos de rotas limpos e sem poluição de comentários JSDoc.
4. **Compatibilidade com Helmet e Express 5:** Ajuste pontual de CSP (`helmet`) apenas nas rotas `/api/docs*` para permitir o carregamento dos assets inline do Swagger UI sem enfraquecer a segurança das demais rotas da API.

---

## 2. Critérios de Sucesso (Success Criteria)

- [ ] `GET /api/docs` renderiza o Swagger UI completo com identidade do GSVR, tags por domínio e botão **Authorize (Bearer JWT)** funcional.
- [ ] `GET /api/docs.json` retorna especificação OpenAPI 3.0.3 válida (sem erros de schema ou `$ref` quebrado).
- [ ] Todos os 15 módulos de rotas de `backend/routes/` estão documentados com métodos, parâmetros, payloads e respostas (`200`, `400`, `401`, `403`, `404`, `409`, `500`).
- [ ] Controle de acesso bloqueia `/api/docs` em produção quando `ENABLE_SWAGGER !== 'true'`, e valida permissão quando habilitado.
- [ ] Testes automatizados validam a integridade da especificação OpenAPI, o controle de acesso e a disponibilidade das rotas `/api/docs` e `/api/docs.json`.

---

## 3. Stack Tecnológica

- **Biblioteca UI:** `swagger-ui-express` (compatível com Express 5)
- **Especificação:** OpenAPI 3.0.3 em módulos CommonJS (`backend/docs/openapi/`)
- **Segurança:** `helmet` (CSP isolado em `/api/docs`), `authenticate` + verificação de perfil `SUPERUSER`/`ADMIN` + flag `ENABLE_SWAGGER`
- **Testes:** `node --test` (`backend/tests/swaggerDocs.test.js`)

---

## 4. Estrutura de Arquivos

```text
backend/
├── package.json                                 # Adicionar dependência swagger-ui-express
├── server.js                                    # Registrar rotas /api/docs e /api/docs.json + CSP isolado
├── middleware/
│   └── swaggerAuth.js                           # Novo: guarda ENABLE_SWAGGER + perfil SUPERUSER/ADMIN em produção
├── docs/
│   └── openapi/
│       ├── index.js                             # Monta documento OpenAPI 3.0.3 (info, servers, securitySchemes, tags, paths, components)
│       ├── schemas.js                           # Schemas reutilizáveis (ErroPadrao, Militar, Ciclo, Requerimento, Exclusao, Escala, etc.)
│       └── paths/
│           ├── authRbacUsers.js                 # authRoutes, userRoutes, rbacRoutes, adminRoutes
│           ├── efetivoOpmCiclos.js              # efetivoRoutes, opmRoutes, cicloRoutes
│           ├── requerimentosVoluntarios.js      # requerimentoDigitalRoutes (Inclusão + Exclusão D), volunteerRoutes, importRoutes
│           └── escalasServicosRelatorios.js     # scheduleRoutes, mySchedulesRoutes, servicoRoutes, financeiroRoutes, reportRoutes
└── tests/
    └── swaggerDocs.test.js                      # Novo: valida spec OpenAPI 3.0.3, tags, securitySchemes e middleware de proteção
```

---

## 5. Breakdown de Tarefas e Agentes

| ID | Tarefa | Agente | Skill | Prioridade | Dependências | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T1** | Instalar `swagger-ui-express` em `backend/package.json` e criar middleware `backend/middleware/swaggerAuth.js` (regra `ENABLE_SWAGGER` + `SUPERUSER`/`ADMIN` em produção) | `backend-specialist` | `nodejs-best-practices` | P0 | — | `package.json` atual → Dependência instalada + middleware de acesso criado → Teste unitário do middleware (dev vs prod bloqueado vs prod autorizado) |
| **T2** | Criar base OpenAPI 3.0.3 em `backend/docs/openapi/index.js` e `backend/docs/openapi/schemas.js` (metadados GSVR, `BearerAuth`, respostas padrão e schemas de domínio) | `backend-specialist` | `api-patterns` | P1 | — | Contratos atuais do GSVR → Base OpenAPI 3.0.3 + schemas reutilizáveis → Validar objeto JSON gerado sem referências órfãs |
| **T3** | Documentar paths dos 15 módulos de rotas em `backend/docs/openapi/paths/` (`authRbacUsers.js`, `efetivoOpmCiclos.js`, `requerimentosVoluntarios.js`, `escalasServicosRelatorios.js`) | `backend-specialist` | `documentation-templates` | P1 | T2 | Todos os arquivos de `backend/routes/*.js` → Paths completos com summaries, tags, parâmetros, requestBody e responses → Conferir cobertura dos 15 módulos |
| **T4** | Registrar `/api/docs` e `/api/docs.json` em `backend/server.js` com ajuste de CSP do `helmet` restrito à rota da documentação e atualizar `deploy_ssh.py` para sincronizar `backend/docs/openapi/` | `backend-specialist` | `nodejs-best-practices` | P2 | T1, T3 | `server.js` + `deploy_ssh.py` → Swagger UI servido em `/api/docs` e JSON em `/api/docs.json` → Acessar `/api/docs` e `/api/docs.json` retornando HTTP 200 |
| **T5** | Criar suite de testes `backend/tests/swaggerDocs.test.js` validando estrutura OpenAPI 3.0.3, existência de `BearerAuth`, cobertura das tags e bloqueio/liberação do `swaggerAuth.js` | `test-engineer` | `testing-patterns` | P3 | T1, T3, T4 | Spec OpenAPI + `swaggerAuth.js` → Suite de testes automatizados → `node --test backend/tests/swaggerDocs.test.js` 100% verde |

---

## 6. Grafo de Dependências

```text
T1 (swagger-ui-express + swaggerAuth.js) ─────────┐
                                                  ├──► T4 (server.js + deploy_ssh.py) ──► T5 (Testes) ──► Phase X
T2 (openapi/index.js + schemas.js) ──► T3 (paths) ┘
```

---

## 7. Phase X — Checklist de Verificação Final

- [ ] **Swagger UI Funcional:** `GET /api/docs` carrega sem erros de CSP/console e exibe todas as tags dos 15 módulos.
- [ ] **Autenticação JWT no Swagger:** Botão **Authorize** aplica `Authorization: Bearer <token>` corretamente nas requisições *Try it out*.
- [ ] **Contrato JSON:** `GET /api/docs.json` retorna OpenAPI `3.0.3` válido com `components.securitySchemes.BearerAuth`.
- [ ] **Proteção em Produção:** Com `NODE_ENV=production` e `ENABLE_SWAGGER` ausente/false, `/api/docs` retorna `404`/`403`; com `ENABLE_SWAGGER=true`, exige perfil autorizado.
- [ ] **Testes e Regressão:** `node --test backend/tests/*.test.js` 100% verde e `python .agents/skills/vulnerability-scanner/scripts/security_scan.py .` sem alertas críticos.
