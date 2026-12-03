'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  calcularHashSnapshot,
  montarSnapshotDocumento
} = require('../services/AssinaturaRequerimentoServico');
const db = require('../db');
const requerimentoDigitalController = require('../controllers/requerimentoDigitalController');

function criarRespostaMock() {
  return {
    statusCode: 200,
    body: null,
    status(codigo) {
      this.statusCode = codigo;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test('Requerimento de Exclusão (Desistência D) — snapshot e regras de negócio', async (t) => {
  const originalGet = db.get;
  const originalQuery = db.query;

  t.afterEach(() => {
    db.get = originalGet;
    db.query = originalQuery;
  });

  await t.test('gera snapshot canônico de EXCLUSAO com tipo D e motivo_desistencia', () => {
    const snap = montarSnapshotDocumento({
      numero_requerimento: '00002/2026-9BPM',
      tipo_requerimento: 'EXCLUSAO',
      motivo_desistencia: 'Motivo particular inadiável em família',
      militar: { id_militar: 10, nome_completo: 'SALOMÃO GOMES', posto_graduacao: '1º Sgt QP', cpf: '03907636406', matricula: '0001204270', opm: '9º BPM' },
      ciclo: { id_ciclo: 0, nome_ciclo: 'Novembro/2026', data_inicio: '2026-11-01', data_fim: '2026-11-30' },
      configuracao: { comandante_nome: 'PEDRO BARBOSA DE OLIVEIRA JÚNIOR', comandante_posto_quadro: 'Ten Cel QOEM', comandante_cargo: 'Comandante do 9º BPM' },
      concorre_motorista: false,
      grade: [{ dia_mes: '2026-11-28', horario_turno: '07:00 ÀS 13:00', tipo: 'D' }],
      assinado_em: '2026-11-23T12:00:00.000Z'
    });

    assert.equal(snap.tipo_requerimento, 'EXCLUSAO');
    assert.equal(snap.motivo_desistencia, 'Motivo particular inadiável em família');
    assert.equal(snap.grade[0].tipo, 'D');
    assert.equal(calcularHashSnapshot(snap).length, 64);
  });

  await t.test('rejeita motivo da desistência com menos de 10 caracteres (400)', async () => {
    const res = criarRespostaMock();
    await requerimentoDigitalController.assinarExclusaoRequerimento(
      {
        params: { mes_referencia: '2026-11' },
        body: {
          itens_exclusao: [{ dia_mes: '2026-11-28', horario_turno: '07:00 ÀS 13:00' }],
          motivo_desistencia: 'curto',
          senha: '123',
          aceite_declaracao: true
        },
        user: { id: 1 }
      },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  await t.test('bloqueia desistência em data passada ou atual (400 PAST_DATE_BLOCKED)', async () => {
    let callIdx = 0;
    db.get = async () => {
      callIdx += 1;
      if (callIdx === 1) return { id: 1, password: '123' }; // users
      if (callIdx === 2) return { id_militar: 10, nome_completo: 'SALOMÃO', posto_graduacao: '1º Sgt', cpf: '123', matricula: '1', opm: '9º BPM' }; // EFETIVO
      return { agora: '2026-11-23T12:00:00Z', hoje: '2026-11-23' }; // relógio
    };

    const res = criarRespostaMock();
    await requerimentoDigitalController.assinarExclusaoRequerimento(
      {
        params: { mes_referencia: '2026-11' },
        body: {
          itens_exclusao: [{ dia_mes: '2026-11-23', horario_turno: '07:00 ÀS 13:00' }],
          motivo_desistencia: 'Consulta médica agendada com antecedência',
          senha: '123',
          aceite_declaracao: true
        },
        user: { id: 1, cpf: '123' }
      },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error.code, 'PAST_DATE_BLOCKED');
  });

  await t.test('bloqueia desistência em dia já escalado (409 DAY_ALREADY_SCHEDULED)', async () => {
    let callIdx = 0;
    db.get = async () => {
      callIdx += 1;
      if (callIdx === 1) return { id: 1, password: '123' };
      if (callIdx === 2) return { id_militar: 10, nome_completo: 'SALOMÃO', posto_graduacao: '1º Sgt', cpf: '123', matricula: '1', opm: '9º BPM' };
      return { agora: '2026-11-23T12:00:00Z', hoje: '2026-11-23' };
    };
    db.query = async (sql) => {
      if (sql.includes('ESCALA_PLANEJAMENTO')) {
        return { rows: [{ dia_mes: '2026-11-28' }] };
      }
      return { rows: [] };
    };

    const res = criarRespostaMock();
    await requerimentoDigitalController.assinarExclusaoRequerimento(
      {
        params: { mes_referencia: '2026-11' },
        body: {
          itens_exclusao: [{ dia_mes: '2026-11-28', horario_turno: '07:00 ÀS 13:00' }],
          motivo_desistencia: 'Viagem familiar inadiável já programada',
          senha: '123',
          aceite_declaracao: true
        },
        user: { id: 1, cpf: '123' }
      },
      res
    );
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.error.code, 'DAY_ALREADY_SCHEDULED');
  });
});
