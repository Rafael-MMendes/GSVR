-- ============================================================
-- MIGRAÇÃO 007: UNIFICAÇÃO DE AUTENTICAÇÃO COM O SISTEMA ACL
-- Arquivo: backend/migrations/007_autenticacao_acl.sql
-- ============================================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS origem_autenticacao VARCHAR(20) NOT NULL DEFAULT 'LOCAL',
  ADD COLUMN IF NOT EXISTS acl_user_id VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_users_origem_autenticacao
  ON users(origem_autenticacao);
