# Manual de Operação e Governança: Ambiente de Desenvolvimento vs Produção (GSVR)

Este documento estabelece o modelo oficial de segregação entre o **Ambiente de Desenvolvimento (Dev/Staging)** e o **Ambiente de Produção (Prod)** no servidor oficial do GSVR (9º BPM).

---

## 1. Visão Geral da Arquitetura de Isolamento

No servidor, os dois ambientes coexistem de forma 100% isolada, garantindo que testes, novas migrações e alterações de código nunca interfiram nas escalas ativas ou nos dados reais dos policiais militares:

| Parâmetro | Ambiente de Produção (PROD) | Ambiente de Desenvolvimento (DEV) |
| :--- | :--- | :--- |
| **Diretório Remoto** | `/home/vps_9bpm/projetos/GSVR - prod` | `/home/vps_9bpm/projetos/GSVR - dev` |
| **Branch Git** | `main` | `dev` (ou feature branches) |
| **Contêiner Banco** | `ft-postgres` | `ft-postgres-dev` |
| **Volume de Dados** | `gsvr-prod_pgdata` | `gsvr-dev_pgdata` |
| **Banco de Dados** | `escala_ft` | `escala_ft_dev` |
| **Contêiner Backend** | `ft-backend` (Porta interna 3001) | `ft-backend-dev` (Porta 3002:3001) |
| **Contêiner Frontend** | `ft-frontend` (Porta interna 5173 / 80) | `ft-frontend-dev` (Porta 5174:80) |
| **Rede Docker Privada**| `ft-network` | `gsvr-dev_ft-network` |
| **URL de Acesso Web** | `https://gsvr.192.168.1.18.nip.io` ou `:5173` | `https://dev-gsvr.192.168.1.18.nip.io` ou `:5174` |
| **Documentação Swagger**| `https://gsvr.192.168.1.18.nip.io/api/docs` | `http://192.168.1.18:3002/api/docs` |

---

## 2. Fluxo de Trabalho Git (Branching & Releases)

```
        (Feature / Ajuste)
  [feat/nova-funcionalidade] ──────────┐
                                       │ (Testes unitários locais)
                                       ▼
                              [branch: dev] ══════════════════════════════════
                                       │
                                       │ 1. Deploy para o Servidor DEV:
                                       │    python deploy_dev_ssh.py
                                       │
                                       │ 2. Testes de Aceite pela Equipe P3
                                       │    (Acesso via http://192.168.1.18:5174)
                                       ▼
                            [Homologado & Aprovado?]
                                  │           │
                               (Sim)         (Não -> Corrige na dev)
                                  │
                                  ▼
                              [branch: main] ═════════════════════════════════
                                       │
                                       │ Deploy Seguro em Produção:
                                       │ python deploy_ssh.py
                                       ▼
                              [Produção Operacional Ativa]
```

---

## 3. Comandos Rápidos de Operação

### A. Para Subir ou Atualizar o Ambiente de Desenvolvimento:
Na máquina de desenvolvimento (com acesso à rede do servidor):
```bash
python deploy_dev_ssh.py
```
Esse script:
1. Conecta via SSH no servidor.
2. Sincroniza todos os arquivos para a pasta `/home/vps_9bpm/projetos/GSVR - dev`.
3. Executa `docker compose -f docker-compose.yml up -d --build` dos contêineres dev.
4. Roda as migrações automáticas de banco (`migrate.js`) no banco isolado `escala_ft_dev`.
5. Roda a bateria de testes automatizados (`npm test`).
6. Exibe a tabela de status dos contêineres.

### B. Para Subir o Código Validado em Produção:
Após aprovação nos testes em Dev e realização do merge para a branch `main`:
```bash
python deploy_ssh.py
```

---

## 4. Configuração no Nginx Proxy Manager (Opcional - Acesso por Domínio)

Se desejar acessar o ambiente de dev por nome de domínio com SSL (em vez de usar a porta `:5174`):
1. Acesse o painel do Nginx Proxy Manager: `http://192.168.1.18:81`
2. Adicione um novo **Proxy Host**:
   - **Domain Names**: `dev-gsvr.192.168.1.18.nip.io`
   - **Forward Hostname / IP**: `ft-frontend-dev`
   - **Forward Port**: `80`
   - **Block Common Exploits**: Ativado
   - **Websockets Support**: Ativado
3. Na aba **Custom locations** (se necessário para rotear `/api`):
   - Location: `/api`
   - Forward Hostname / IP: `ft-backend-dev`
   - Forward Port: `3001`
4. Na aba **SSL**:
   - Selecione o certificado existente ou gere um novo Let's Encrypt / Force SSL.
