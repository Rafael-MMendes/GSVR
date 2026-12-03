# Plano: Unificação de Login e Senha entre ACL e GSVR

## 1. Visão Geral (Overview)

Integrar o fluxo de autenticação do **GSVR** à **API REST do sistema ACL** (hospedado no mesmo servidor Docker `192.168.1.18`), estabelecendo o **ACL como fonte de verdade única** para login e senha, com vinculação de identidade por **CPF**, provisionamento/espelhamento automático na tabela `users` do GSVR e **fallback local exclusivo para `SUPERUSER`** em caso de indisponibilidade do ACL.

- **Tipo de Projeto:** `BACKEND` + ajuste pontual de UX no `FRONTEND` (Node.js/Express + PostgreSQL + React)

### Decisões Confirmadas
1. **Mecanismo de Integração:** Chamada HTTP REST server-to-server do backend GSVR (`ft-backend`) para o endpoint de autenticação da API do ACL (`ACL_API_URL` configurável via `.env`, com timeout curto ex.: `5000ms`).
2. **Fonte de Verdade Única (ACL):**
   - No `POST /api/login`, o GSVR envia `cpf` + `password` para a API do ACL.
   - Se o ACL aprovar (`200 OK`), o GSVR sincroniza/espelha o usuário na tabela `users` vinculando pelo **CPF** (e vinculando ao registro correspondente em `EFETIVO` quando existir), preservando os papéis/permissões RBAC do GSVR e emitindo o JWT padrão do GSVR.
   - **Troca de senha:** Como o ACL é a fonte de verdade, a alteração/recuperação de senha deve ser direcionada ao ACL (ou bloqueada localmente para contas gerenciadas pelo ACL com mensagem clara, mantendo troca local apenas para `SUPERUSER` local).
   - **Assinatura Eletrônica do Requerimento Digital:** `verificarSenhaUsuario` (`AssinaturaRequerimentoServico.js`) também valida a senha contra o ACL para contas sincronizadas, garantindo que a senha usada na assinatura seja sempre a mesma do ACL.
3. **Vínculo por CPF e Fallback Seguro:**
   - Chave única de correlação: **CPF normalizado** (11 dígitos numéricos).
   - **Fallback exclusivo para `SUPERUSER`:** Em caso de erro de rede/timeout (`ECONNREFUSED`, `ETIMEDOUT`, `5xx`) do ACL, apenas usuários com perfil `SUPERUSER` podem autenticar via hash `bcrypt` local. Demais usuários recebem `503 ACL_UNAVAILABLE` com mensagem clara.
4. **Ambiente Docker (`192.168.1.18`):** Configurar `ACL_API_URL`, `ACL_LOGIN_PATH` (padrão configurável, ex.: `/api/auth/login` ou `/api/login`) e `ACL_TIMEOUT_MS` no `.env` e `docker-compose.prod.yml` (usando a rede Docker compartilhada ou `host.docker.internal` / IP do host).

---

## 2. Critérios de Sucesso (Success Criteria)

- [ ] Usuário cadastrado no ACL consegue fazer login no GSVR usando exatamente o mesmo CPF e senha do ACL, recebendo JWT válido do GSVR com seus papéis/permissões.
- [ ] Alterar a senha no ACL reflete imediatamente no próximo login no GSVR (e na assinatura eletrônica do Requerimento Digital), sem necessidade de intervenção manual.
- [ ] Senha incorreta no ACL retorna `401` no GSVR (sem cair em fallback local para usuários comuns).
- [ ] Se o container do ACL estiver fora do ar, `SUPERUSER` ainda consegue logar localmente para manutenção, enquanto demais usuários recebem `503` amigável.
- [ ] Toda tentativa de login via ACL, fallback de `SUPERUSER` e indisponibilidade do ACL é registrada em `audit_logs`.

---

## 3. Stack Tecnológica

- **Backend:** Node.js (`fetch` nativo / `AbortController` para timeout) + Express + PostgreSQL
- **Segurança:** Normalização estrita de CPF, timeout de rede, nunca logar senhas em texto plano, trilha em `audit_logs`
- **Testes:** `node --test` (`backend/tests/autenticacaoAcl.test.js`)

---

## 4. Estrutura de Arquivos Afetados

```text
backend/
├── migrations/
│   └── 007_autenticacao_acl.sql                 # Novo: colunas origem_autenticacao ('ACL'|'LOCAL') e acl_user_id em users
├── services/
│   ├── AclAuthServico.js                        # Novo: cliente HTTP para validar credenciais no ACL (timeout, retry zero, mapeamento de erros)
│   └── AssinaturaRequerimentoServico.js         # Atualizar: validar senha via AclAuthServico quando conta for origem 'ACL'
├── controllers/
│   └── authController.js                        # Atualizar: login delegado ao ACL + espelhamento por CPF + fallback SUPERUSER + bloqueio troca senha local para contas ACL
└── tests/
    └── autenticacaoAcl.test.js                  # Novo: testes unitários (sucesso ACL, senha inválida, auto-espelhamento, fallback SUPERUSER, ACL offline 503)

frontend/src/components/
├── LoginScreen.jsx                              # Atualizar: dica discreta informando uso da mesma senha do ACL
└── ProfilePage.jsx                              # Atualizar: se origem_autenticacao === 'ACL', orientar alteração de senha no portal ACL
```

---

## 5. Breakdown de Tarefas e Agentes

| ID | Tarefa | Agente | Skill | Prioridade | Dependências | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T1** | Descobrir no servidor `192.168.1.18` o nome do container, porta, rede Docker e contrato exato do endpoint de login da API do ACL (`POST` payload + resposta) | `devops-engineer` | `server-management` | P0 | — | Acesso SSH `192.168.1.18` → URL interna Docker, endpoint e formato JSON do ACL confirmados → Testar conectividade a partir do `ft-backend` |
| **T2** | Criar migração `007_autenticacao_acl.sql` adicionando `origem_autenticacao VARCHAR(20) DEFAULT 'LOCAL'` e `acl_user_id VARCHAR(100)` na tabela `users` | `database-architect` | `database-design` | P0 | — | Schema `users` atual → Migração idempotente aplicada → Validar colunas no `ft-postgres` |
| **T3** | Implementar `backend/services/AclAuthServico.js` (cliente HTTP com `AbortController`, timeout configurável, mapeamento de `200`, `401/403` e `5xx/rede`) | `backend-specialist` | `nodejs-best-practices` | P1 | T1 | Contrato da API ACL → Serviço `autenticarNoAcl(cpf, senha)` retornando `{ autenticado, indisponivel, usuarioAcl }` → Testes unitários com mock HTTP |
| **T4** | Integrar `AclAuthServico` em `backend/controllers/authController.js` (login via ACL, espelhamento por CPF em `users` + vínculo com `EFETIVO`, fallback exclusivo para `SUPERUSER` e ajuste em `change-password`) | `backend-specialist` | `api-patterns` | P1 | T2, T3 | `authController.js` atual → Fluxo unificado com trilha em `audit_logs` → Testar login ACL válido, inválido e ACL offline |
| **T5** | Integrar `AclAuthServico` em `AssinaturaRequerimentoServico.js` (`verificarSenhaUsuario`) para que a assinatura eletrônica do Requerimento Digital valide a mesma senha do ACL | `backend-specialist` | `clean-code` | P2 | T3, T4 | `AssinaturaRequerimentoServico.js` → Validação de senha delegada ao ACL para contas `origem_autenticacao = 'ACL'` → Testar assinatura com senha do ACL |
| **T6** | Ajustar `LoginScreen.jsx` e `ProfilePage.jsx` para informar uso das credenciais do ACL e ocultar/orientar troca de senha local quando `origem_autenticacao === 'ACL'` | `frontend-specialist` | `frontend-architecture` | P2 | T4 | Telas atuais → UX clara sem confusão sobre onde trocar a senha → Validar build Vite |
| **T7** | Criar suite `backend/tests/autenticacaoAcl.test.js` cobrindo todos os cenários (ACL OK, ACL 401, ACL offline + usuário comum 503, ACL offline + SUPERUSER fallback OK, assinatura digital com senha ACL) | `test-engineer` | `testing-patterns` | P3 | T4, T5 | Serviços T3–T5 → Suite automatizada completa → `node --test backend/tests/autenticacaoAcl.test.js` 100% verde |

---

## 6. Grafo de Dependências

```text
T1 (Descoberta API/Container ACL no servidor) ──► T3 (AclAuthServico.js) ──┐
T2 (Migração 007 em users) ────────────────────────────────────────────────┼──► T4 (authController.js) ──► T6 (LoginScreen + ProfilePage)
                                                                           │                          ├──► T5 (AssinaturaRequerimentoServico)
                                                                           │                          └──► T7 (Testes) ──► Phase X
```

---

## 7. Phase X — Checklist de Verificação Final

- [ ] **Login Unificado:** Usuário autentica no GSVR com exatamente o mesmo CPF e senha cadastrados no ACL.
- [ ] **Sincronia de Senha:** Senha alterada no ACL passa a valer imediatamente no GSVR (login e assinatura de requerimento).
- [ ] **Fallback SUPERUSER:** Com ACL indisponível, `SUPERUSER` autentica localmente e usuários comuns recebem `503 ACL_UNAVAILABLE`.
- [ ] **Segurança:** Nenhuma senha em texto plano registrada em logs; timeout configurado para evitar travamento do `ft-backend`.
- [ ] **Testes & Deploy:** `node --test backend/tests/*.test.js` 100% verde, migração `007` aplicada no `ft-postgres` e containers reiniciados.
