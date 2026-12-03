-- Migration 008: Liberação Individual de Requerimento Digital por Militar e Mês de Referência
-- Permite que o operador libere um militar específico fora da janela global.

CREATE TABLE IF NOT EXISTS LIBERACAO_INDIVIDUAL_REQUERIMENTO (
  id_liberacao SERIAL PRIMARY KEY,
  mes_referencia VARCHAR(7) NOT NULL,
  id_militar INTEGER NOT NULL REFERENCES EFETIVO(id_militar) ON DELETE CASCADE,
  data_abertura TIMESTAMPTZ NOT NULL,
  data_fechamento TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ABERTA',
  motivo TEXT,
  id_usuario_liberacao INTEGER REFERENCES users(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_liberacao_individual_mes_militar UNIQUE (mes_referencia, id_militar)
);

CREATE INDEX IF NOT EXISTS idx_liberacao_individual_mes_status
  ON LIBERACAO_INDIVIDUAL_REQUERIMENTO(mes_referencia, status);
