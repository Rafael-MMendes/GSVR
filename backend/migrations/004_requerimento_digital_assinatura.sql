-- ============================================================
-- MIGRAÇÃO 004: REQUERIMENTO DIGITAL DO MILITAR, JANELAS E ASSINATURA ELETRÔNICA
-- Arquivo: backend/migrations/004_requerimento_digital_assinatura.sql
-- Preserva 100% o fluxo atual de importação de PDFs (origem_cadastro DEFAULT 'PDF')
-- ============================================================

-- 1. Configuração Institucional (Comandante do Batalhão / OPM / Cidade do Quartel)
CREATE TABLE IF NOT EXISTS CONFIGURACAO_INSTITUCIONAL (
  id_config               INTEGER PRIMARY KEY DEFAULT 1 CHECK (id_config = 1),
  comandante_nome         VARCHAR(200) NOT NULL DEFAULT 'PEDRO BARBOSA DE OLIVEIRA JÚNIOR',
  comandante_posto_quadro VARCHAR(100) NOT NULL DEFAULT 'Ten Cel QOEM',
  comandante_cargo        VARCHAR(150) NOT NULL DEFAULT 'Comandante do 9º BPM',
  opm_nome                VARCHAR(150) NOT NULL DEFAULT '9º BATALHÃO DE POLÍCIA MILITAR',
  comando_regional        VARCHAR(150) NOT NULL DEFAULT 'COMANDO DE POLICIAMENTO DA REGIÃO SERTÃO',
  cidade_quartel          VARCHAR(120) NOT NULL DEFAULT 'Delmiro Gouveia',
  atualizado_por          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO CONFIGURACAO_INSTITUCIONAL (id_config)
VALUES (1)
ON CONFLICT (id_config) DO NOTHING;

-- 2. Janela de Liberação de Requerimentos por Ciclo Operacional
CREATE TABLE IF NOT EXISTS JANELA_REQUERIMENTO (
  id_janela               SERIAL PRIMARY KEY,
  id_ciclo                INTEGER NOT NULL UNIQUE REFERENCES CICLOS(id_ciclo) ON DELETE CASCADE,
  abertura_em             TIMESTAMP NOT NULL,
  fechamento_em           TIMESTAMP NOT NULL,
  ativo                   BOOLEAN NOT NULL DEFAULT FALSE,
  atualizado_por          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_janela_intervalo CHECK (fechamento_em > abertura_em)
);

-- 3. Extensão retrocompatível em REQUERIMENTOS
CREATE SEQUENCE IF NOT EXISTS seq_numero_requerimento START WITH 1 INCREMENT BY 1;

ALTER TABLE REQUERIMENTOS
  ADD COLUMN IF NOT EXISTS numero_requerimento VARCHAR(40),
  ADD COLUMN IF NOT EXISTS origem_cadastro VARCHAR(20) NOT NULL DEFAULT 'PDF',
  ADD COLUMN IF NOT EXISTS concorre_motorista BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_requerimentos_numero_digital
  ON REQUERIMENTOS(numero_requerimento)
  WHERE numero_requerimento IS NOT NULL AND origem_cadastro = 'PORTAL_WEB';

-- 4. Trilha imutável de Assinaturas Eletrônicas com validade jurídica
CREATE TABLE IF NOT EXISTS ASSINATURAS_REQUERIMENTO (
  id_assinatura           SERIAL PRIMARY KEY,
  id_requerimento         INTEGER NOT NULL REFERENCES REQUERIMENTOS(id_requerimento) ON DELETE CASCADE,
  versao                  INTEGER NOT NULL DEFAULT 1,
  id_usuario_assinante    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  id_militar              INTEGER NOT NULL REFERENCES EFETIVO(id_militar) ON DELETE CASCADE,
  numero_requerimento     VARCHAR(40) NOT NULL,
  codigo_identificador    VARCHAR(20) NOT NULL,
  codigo_verificador      VARCHAR(20) NOT NULL,
  codigo_crc              VARCHAR(20) NOT NULL,
  hash_sha256             CHAR(64) NOT NULL,
  snapshot_documento      JSONB NOT NULL,
  assinado_em             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_origem               VARCHAR(64),
  user_agent              TEXT,
  vigente                 BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_assinaturas_req_vigente
  ON ASSINATURAS_REQUERIMENTO(id_requerimento, vigente);

CREATE UNIQUE INDEX IF NOT EXISTS uq_assinaturas_identificador
  ON ASSINATURAS_REQUERIMENTO(codigo_identificador);

-- 5. Permissão RBAC para gestão de janelas e configuração do Comandante
INSERT INTO permissions (code, descricao, modulo) VALUES
  ('requerimento:gerenciar_janela', 'Gerenciar liberação de requerimentos digitais e dados do Comandante', 'escalas')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r, permissions p
  WHERE r.nome IN ('SUPERUSER', 'ADMIN', 'GERENTE')
    AND p.code = 'requerimento:gerenciar_janela'
ON CONFLICT DO NOTHING;
