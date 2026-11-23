'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  calcularHashSnapshot,
  gerarCodigosVerificacao,
  montarSnapshotDocumento,
  calcularStatusJanela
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

test('AssinaturaRequerimentoServico — integridade criptográfica e janelas', async (t) => {
  await t.test('calcula SHA-256 determinístico independentemente da ordem da grade', () => {
    const base = {
      numero_requerimento: '00001/2026-9BPM',
      militar: { id_militar: 10, nome_completo: 'SALOMÃO GOMES', posto_graduacao: '1º Sgt QP', cpf: '03907636406', matricula: '0001204270', opm: '9º BPM' },
      ciclo: { id_ciclo: 7, nome_ciclo: 'Novembro/2026', data_inicio: '2026-10-16', data_fim: '2026-11-15' },
      configuracao: { comandante_nome: 'PEDRO BARBOSA DE OLIVEIRA JÚNIOR', comandante_posto_quadro: 'Ten Cel QOEM', comandante_cargo: 'Comandante do 9º BPM' },
      concorre_motorista: true,
      assinado_em: '2026-11-23T12:00:00.000Z'
    };

    const snapA = montarSnapshotDocumento({
      ...base,
      grade: [
        { dia_mes: '2026-11-05', horario_turno: '13:00 ÀS 19:00', tipo: 'X' },
        { dia_mes: '2026-11-04', horario_turno: '07:00 ÀS 13:00', tipo: 'S' }
      ]
    });
    const snapB = montarSnapshotDocumento({
      ...base,
      grade: [
        { dia_mes: '2026-11-04', horario_turno: '07:00 ÀS 13:00', tipo: 'S' },
        { dia_mes: '2026-11-05', horario_turno: '13:00 ÀS 19:00', tipo: 'X' }
      ]
    });

    const hashA = calcularHashSnapshot(snapA);
    const hashB = calcularHashSnapshot(snapB);
    assert.equal(hashA.length, 64);
    assert.equal(hashA, hashB);

    const codigos = gerarCodigosVerificacao(hashA, 42, 1);
    assert.ok(codigos.codigo_identificador.length >= 7);
    assert.equal(codigos.codigo_verificador.length, 5);
    assert.equal(codigos.codigo_crc.length, 8);
  });

  await t.test('calcula corretamente status ABERTA, AGENDADA e ENCERRADA da janela', () => {
    const agora = new Date('2026-11-23T12:00:00Z');
    assert.equal(calcularStatusJanela({ ativo: true, abertura_em: '2026-11-23T08:00:00Z', fechamento_em: '2026-11-25T18:00:00Z' }, agora), 'ABERTA');
    assert.equal(calcularStatusJanela({ ativo: true, abertura_em: '2026-11-24T08:00:00Z', fechamento_em: '2026-11-25T18:00:00Z' }, agora), 'AGENDADA');
    assert.equal(calcularStatusJanela({ ativo: true, abertura_em: '2026-11-20T08:00:00Z', fechamento_em: '2026-11-22T18:00:00Z' }, agora), 'ENCERRADA');
    assert.equal(calcularStatusJanela({ ativo: false, abertura_em: '2026-11-23T08:00:00Z', fechamento_em: '2026-11-25T18:00:00Z' }, agora), 'ENCERRADA');
  });
});

test('requerimentoDigitalController — validações de bloqueio e verificação pública', async (t) => {
  const originalGet = db.get;
  t.afterEach(() => {
    db.get = originalGet;
  });

  await t.test('bloqueia assinatura sem aceite da declaração legal (400)', async () => {
    const res = criarRespostaMock();
    await requerimentoDigitalController.assinarMeuRequerimento(
      { params: { mes_referencia: '2026-11' }, body: { concorre_motorista: true, grade: [{ dia_mes: '2026-11-20', horario_turno: '07:00 ÀS 13:00', tipo: 'X' }], senha: '123', aceite_declaracao: false }, user: { id: 1 } },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  await t.test('bloqueia assinatura quando janela do mês está encerrada (403)', async () => {
    db.get = async () => ({
      ativo: false,
      abertura_em: '2026-11-20T08:00:00Z',
      fechamento_em: '2026-11-21T18:00:00Z',
      agora: '2026-11-23T12:00:00Z'
    });
    const res = criarRespostaMock();
    await requerimentoDigitalController.assinarMeuRequerimento(
      { params: { mes_referencia: '2026-11' }, body: { concorre_motorista: false, grade: [{ dia_mes: '2026-11-20', horario_turno: '07:00 ÀS 13:00', tipo: 'X' }], senha: '123', aceite_declaracao: true }, user: { id: 1 } },
      res
    );
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.error.code, 'WINDOW_CLOSED');
  });

  await t.test('bloqueia liberação de janela se faltar algum dos 2 ciclos do mês (400 CYCLES_MISSING)', async () => {
    db.get = async () => null;
    const res = criarRespostaMock();
    await requerimentoDigitalController.salvarJanela(
      { params: { mes_referencia: '2027-05' }, body: { abertura_em: '2027-04-20T08:00:00Z', fechamento_em: '2027-04-25T18:00:00Z', ativo: true }, user: { id: 1 } },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error.code, 'CYCLES_MISSING');
  });

  await t.test('verifica autenticidade pública confirmando integridade intacta do hash', async () => {
    const snap = montarSnapshotDocumento({
      numero_requerimento: '00001/2026-9BPM',
      militar: { id_militar: 10, nome_completo: 'SALOMÃO GOMES', posto_graduacao: '1º Sgt QP', cpf: '03907636406', matricula: '0001204270', opm: '9º BPM' },
      ciclo: { id_ciclo: 7, nome_ciclo: 'Novembro/2026', data_inicio: '2026-10-16', data_fim: '2026-11-15' },
      configuracao: { comandante_nome: 'PEDRO BARBOSA DE OLIVEIRA JÚNIOR', comandante_posto_quadro: 'Ten Cel QOEM', comandante_cargo: 'Comandante do 9º BPM' },
      concorre_motorista: true,
      grade: [{ dia_mes: '2026-11-05', horario_turno: '07:00 ÀS 13:00', tipo: 'X' }],
      assinado_em: '2026-11-23T12:00:00.000Z'
    });
    const hash = calcularHashSnapshot(snap);
    db.get = async () => ({
      numero_requerimento: '00001/2026-9BPM',
      versao: 1,
      codigo_identificador: '1000011',
      codigo_verificador: '12345',
      codigo_crc: '87654321',
      hash_sha256: hash,
      assinado_em: '2026-11-23T12:00:00.000Z',
      vigente: true,
      snapshot_documento: snap
    });

    const res = criarRespostaMock();
    await requerimentoDigitalController.verificarAutenticidadePublica(
      { query: { identificador: '1000011', verificador: '12345', crc: '87654321' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.autentico, true);
    assert.equal(res.body.integridade_intacta, true);
    assert.equal(res.body.dados.numero_requerimento, '00001/2026-9BPM');
  });
});
