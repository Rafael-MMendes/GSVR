'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../db');
const controller = require('../controllers/requerimentoDigitalController');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; }
  };
}

test('Liberação Individual e PDFs em lote', async (t) => {
  await t.test('salvarLiberacaoIndividual valida campos obrigatórios (400)', async () => {
    const req = { params: { mes_referencia: '2026-12' }, body: { id_militar: 10 }, user: { id: 1 } };
    const res = createMockRes();
    await controller.salvarLiberacaoIndividual(req, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
  });

  await t.test('obterDadosPdfMilitar retorna 404 quando não há assinatura vigente', async () => {
    const origGet = db.get;
    db.get = async () => null;
    try {
      const req = { params: { id_militar: '99', mes_referencia: '2026-12' } };
      const res = createMockRes();
      await controller.obterDadosPdfMilitar(req, res);
      assert.equal(res.statusCode, 404);
      assert.equal(res.body.error.code, 'SIGNATURE_NOT_FOUND');
    } finally {
      db.get = origGet;
    }
  });

  await t.test('obterDadosPdfsLote retorna lista de assinaturas vigentes do mês', async () => {
    const origQuery = db.query;
    db.query = async () => ({
      rows: [{ id_militar: 10, numero_requerimento: 'REQ-2026-0001', mes_referencia: '2026-12' }]
    });
    try {
      const req = { params: { mes_referencia: '2026-12' } };
      const res = createMockRes();
      await controller.obterDadosPdfsLote(req, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.length, 1);
    } finally {
      db.query = origQuery;
    }
  });
});
