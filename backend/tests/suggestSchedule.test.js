'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../db');
const scheduleController = require('../controllers/scheduleController');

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

test('scheduleController.suggestSchedule', async (t) => {
  const originalGet = db.get;
  const originalQuery = db.query;

  t.afterEach(() => {
    db.get = originalGet;
    db.query = originalQuery;
  });

  await t.test('retorna 400 padronizado quando data e ciclo estão ausentes', async () => {
    const res = criarRespostaMock();
    await scheduleController.suggestSchedule({ body: {} }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  await t.test('aceita date/turno e data_servico/horario_servico retornando suggested e suggestedPatrols', async () => {
    db.get = async () => ({ qtd_equipes_planejadas: 1 });
    db.query = async () => ({
      rows: [
        { id_militar: 10, id: 100, name: 'SILVA', rank: 'SD', motorista: 'Não', motorista_turno: false, exec_count: 1, plan_count: 0 },
        { id_militar: 20, id: 101, name: 'SOUZA', rank: 'CB', motorista: 'Sim', motorista_turno: true, exec_count: 0, plan_count: 1 }
      ]
    });

    const res1 = criarRespostaMock();
    await scheduleController.suggestSchedule(
      { body: { id_ciclo: 5, date: '2026-11-20', turno: '07:00 ÀS 13:00' } },
      res1
    );
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.body.success, true);
    assert.equal(res1.body.suggested.length, 1);
    assert.equal(res1.body.suggestedPatrols.length, 1);
    assert.equal(res1.body.suggestedPatrols[0].members[0].id_militar, 10);
    assert.equal(res1.body.suggestedPatrols[0].members[1].id_militar, 20);
    assert.equal(res1.body.suggestedPatrols[0].members[2], null);

    const res2 = criarRespostaMock();
    await scheduleController.suggestSchedule(
      { body: { id_ciclo: 5, data_servico: '2026-11-20', horario_servico: '07:00 ÀS 13:00' } },
      res2
    );
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.suggestedPatrols.length, 1);
  });
});
