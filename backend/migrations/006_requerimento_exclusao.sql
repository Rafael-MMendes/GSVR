-- ============================================================
-- MIGRAÇÃO 006: REQUERIMENTO DIGITAL DE EXCLUSÃO (DESISTÊNCIA D)
-- Arquivo: backend/migrations/006_requerimento_exclusao.sql
-- ============================================================

-- 1. Tipo de requerimento e motivo da desistência na trilha de assinaturas
ALTER TABLE ASSINATURAS_REQUERIMENTO
  ADD COLUMN IF NOT EXISTS tipo_requerimento VARCHAR(20) NOT NULL DEFAULT 'INCLUSAO',
  ADD COLUMN IF NOT EXISTS motivo_desistencia TEXT;

CREATE INDEX IF NOT EXISTS idx_assinaturas_militar_mes_tipo
  ON ASSINATURAS_REQUERIMENTO(id_militar, mes_referencia, tipo_requerimento, vigente);
