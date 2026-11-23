-- ============================================================
-- MIGRAÇÃO 005: REQUERIMENTO DIGITAL POR MÊS DE REFERÊNCIA
-- Arquivo: backend/migrations/005_requerimento_mensal.sql
-- ============================================================

-- 1. Evolução de JANELA_REQUERIMENTO para operar por Mês de Referência (YYYY-MM)
--    vinculado obrigatoriamente aos 2 ciclos que cobrem o mês (anterior + corrente)
ALTER TABLE JANELA_REQUERIMENTO
  ALTER COLUMN id_ciclo DROP NOT NULL;

ALTER TABLE JANELA_REQUERIMENTO
  ADD COLUMN IF NOT EXISTS mes_referencia VARCHAR(7),
  ADD COLUMN IF NOT EXISTS id_ciclo_anterior INTEGER REFERENCES CICLOS(id_ciclo) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS id_ciclo_corrente INTEGER REFERENCES CICLOS(id_ciclo) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_janela_mes_referencia
  ON JANELA_REQUERIMENTO(mes_referencia)
  WHERE mes_referencia IS NOT NULL;

-- 2. Indexação de Mês de Referência em REQUERIMENTOS e ASSINATURAS_REQUERIMENTO
ALTER TABLE REQUERIMENTOS
  ADD COLUMN IF NOT EXISTS mes_referencia VARCHAR(7);

CREATE INDEX IF NOT EXISTS idx_requerimentos_militar_mes
  ON REQUERIMENTOS(id_militar, mes_referencia);

ALTER TABLE ASSINATURAS_REQUERIMENTO
  ADD COLUMN IF NOT EXISTS mes_referencia VARCHAR(7);

CREATE INDEX IF NOT EXISTS idx_assinaturas_militar_mes
  ON ASSINATURAS_REQUERIMENTO(id_militar, mes_referencia, vigente);
