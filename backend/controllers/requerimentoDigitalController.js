'use strict';

const db = require('../db');
const { auditLog } = require('../utils/helpers');
const {
  TEXTO_DECLARACAO_LEGAL,
  TEXTO_REFERENCIA_LEGAL,
  calcularHashSnapshot,
  gerarCodigosVerificacao,
  gerarNumeroRequerimento,
  montarSnapshotDocumento,
  verificarSenhaUsuario,
  calcularStatusJanela
} = require('../services/AssinaturaRequerimentoServico');

const TURNOS_PERMITIDOS = new Set([
  '07:00 ÀS 13:00',
  '13:00 ÀS 19:00',
  '19:00 ÀS 01:00',
  '01:00 ÀS 07:00'
]);

const requerimentoDigitalController = {};

async function obterConfiguracaoAtual() {
  const row = await db.get('SELECT * FROM CONFIGURACAO_INSTITUCIONAL WHERE id_config = 1');
  if (row) return row;
  return {
    id_config: 1,
    comandante_nome: 'PEDRO BARBOSA DE OLIVEIRA JÚNIOR',
    comandante_posto_quadro: 'Ten Cel QOEM',
    comandante_cargo: 'Comandante do 9º BPM',
    opm_nome: '9º BATALHÃO DE POLÍCIA MILITAR',
    comando_regional: 'COMANDO DE POLICIAMENTO DA REGIÃO SERTÃO',
    cidade_quartel: 'Delmiro Gouveia'
  };
}

/**
 * GET /api/requerimentos/configuracao-institucional
 */
requerimentoDigitalController.obterConfiguracaoInstitucional = async (req, res) => {
  try {
    const config = await obterConfiguracaoAtual();
    res.json({ success: true, data: config });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * PUT /api/requerimentos/configuracao-institucional
 */
requerimentoDigitalController.salvarConfiguracaoInstitucional = async (req, res) => {
  try {
    const {
      comandante_nome,
      comandante_posto_quadro,
      comandante_cargo,
      opm_nome,
      comando_regional,
      cidade_quartel
    } = req.body || {};

    if (!comandante_nome || !String(comandante_nome).trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'O nome do Comandante do Batalhão é obrigatório.' }
      });
    }

    await db.query(`
      INSERT INTO CONFIGURACAO_INSTITUCIONAL (
        id_config, comandante_nome, comandante_posto_quadro, comandante_cargo,
        opm_nome, comando_regional, cidade_quartel, atualizado_por, updated_at
      ) VALUES (1, $1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      ON CONFLICT (id_config) DO UPDATE SET
        comandante_nome = EXCLUDED.comandante_nome,
        comandante_posto_quadro = EXCLUDED.comandante_posto_quadro,
        comandante_cargo = EXCLUDED.comandante_cargo,
        opm_nome = EXCLUDED.opm_nome,
        comando_regional = EXCLUDED.comando_regional,
        cidade_quartel = EXCLUDED.cidade_quartel,
        atualizado_por = EXCLUDED.atualizado_por,
        updated_at = CURRENT_TIMESTAMP
    `, [
      String(comandante_nome).trim(),
      String(comandante_posto_quadro || 'Ten Cel QOEM').trim(),
      String(comandante_cargo || 'Comandante do 9º BPM').trim(),
      String(opm_nome || '9º BATALHÃO DE POLÍCIA MILITAR').trim(),
      String(comando_regional || 'COMANDO DE POLICIAMENTO DA REGIÃO SERTÃO').trim(),
      String(cidade_quartel || 'Delmiro Gouveia').trim(),
      req.user?.id || null
    ]);

    await auditLog('CONFIG_COMANDANTE_ATUALIZADA', req.user, req.ip, {
      comandante_nome: String(comandante_nome).trim()
    });

    const atualizada = await obterConfiguracaoAtual();
    res.json({ success: true, data: atualizada });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/requerimentos/janelas
 */
requerimentoDigitalController.listarJanelas = async (req, res) => {
  try {
    const agoraRes = await db.get('SELECT NOW() AS agora');
    const agora = agoraRes?.agora ? new Date(agoraRes.agora) : new Date();

    const { rows } = await db.query(`
      SELECT
        c.id_ciclo,
        c.nome_ciclo,
        c.data_inicio,
        c.data_fim,
        c.status AS status_ciclo,
        j.id_janela,
        j.abertura_em,
        j.fechamento_em,
        COALESCE(j.ativo, FALSE) AS ativo,
        j.updated_at,
        (SELECT COUNT(*)::int FROM REQUERIMENTOS r WHERE r.id_ciclo = c.id_ciclo AND r.origem_cadastro = 'PORTAL_WEB') AS total_portal,
        (SELECT COUNT(*)::int FROM REQUERIMENTOS r WHERE r.id_ciclo = c.id_ciclo AND r.origem_cadastro = 'PDF') AS total_pdf,
        (SELECT COUNT(*)::int FROM REQUERIMENTOS r WHERE r.id_ciclo = c.id_ciclo AND r.origem_cadastro = 'MISTO') AS total_misto
      FROM CICLOS c
      LEFT JOIN JANELA_REQUERIMENTO j ON j.id_ciclo = c.id_ciclo
      ORDER BY c.data_inicio DESC
    `);

    const dados = rows.map((r) => ({
      ...r,
      status_janela: calcularStatusJanela(r.id_janela ? r : null, agora)
    }));

    res.json({ success: true, agora_servidor: agora.toISOString(), data: dados });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * PUT /api/requerimentos/janelas/:id_ciclo
 */
requerimentoDigitalController.salvarJanela = async (req, res) => {
  try {
    const idCiclo = Number(req.params.id_ciclo);
    const { abertura_em, fechamento_em, ativo } = req.body || {};

    if (!idCiclo || !abertura_em || !fechamento_em) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Ciclo, data/hora de abertura e fechamento são obrigatórios.' }
      });
    }

    const dtAbertura = new Date(abertura_em);
    const dtFechamento = new Date(fechamento_em);
    if (Number.isNaN(dtAbertura.getTime()) || Number.isNaN(dtFechamento.getTime()) || dtFechamento <= dtAbertura) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'A data/hora de fechamento deve ser posterior à data/hora de abertura.' }
      });
    }

    await db.query(`
      INSERT INTO JANELA_REQUERIMENTO (id_ciclo, abertura_em, fechamento_em, ativo, atualizado_por, updated_at)
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
      ON CONFLICT (id_ciclo) DO UPDATE SET
        abertura_em = EXCLUDED.abertura_em,
        fechamento_em = EXCLUDED.fechamento_em,
        ativo = EXCLUDED.ativo,
        atualizado_por = EXCLUDED.atualizado_por,
        updated_at = CURRENT_TIMESTAMP
    `, [idCiclo, dtAbertura, dtFechamento, Boolean(ativo), req.user?.id || null]);

    await auditLog('JANELA_REQUERIMENTO_SALVA', req.user, req.ip, {
      id_ciclo: idCiclo,
      abertura_em: dtAbertura.toISOString(),
      fechamento_em: dtFechamento.toISOString(),
      ativo: Boolean(ativo)
    });

    const janela = await db.get('SELECT * FROM JANELA_REQUERIMENTO WHERE id_ciclo = $1', [idCiclo]);
    res.json({
      success: true,
      data: {
        ...janela,
        status_janela: calcularStatusJanela(janela, new Date())
      }
    });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/meu-requerimento/status
 */
requerimentoDigitalController.obterMeuStatus = async (req, res) => {
  try {
    const militar = await db.get(
      `SELECT id_militar, posto_graduacao, nome_guerra, nome_completo, cpf, matricula, numero_ordem, opm, motorista
       FROM EFETIVO
       WHERE cpf = $1 OR matricula = $2 OR numero_ordem = $2
       LIMIT 1`,
      [req.user.cpf || '', req.user.numero_ordem || '']
    );

    if (!militar) {
      return res.status(404).json({
        success: false,
        error: { code: 'MILITAR_NOT_FOUND', message: 'Cadastro militar não encontrado para este usuário.' }
      });
    }

    const agoraRes = await db.get('SELECT NOW() AS agora');
    const agora = agoraRes?.agora ? new Date(agoraRes.agora) : new Date();
    const configuracao = await obterConfiguracaoAtual();

    const { rows: ciclosJanelas } = await db.query(`
      SELECT
        c.id_ciclo, c.nome_ciclo, c.data_inicio, c.data_fim, c.status AS status_ciclo,
        j.id_janela, j.abertura_em, j.fechamento_em, COALESCE(j.ativo, FALSE) AS ativo
      FROM CICLOS c
      JOIN JANELA_REQUERIMENTO j ON j.id_ciclo = c.id_ciclo
      ORDER BY c.data_inicio DESC
    `);

    const ciclos = [];
    for (const cj of ciclosJanelas) {
      const statusJanela = calcularStatusJanela(cj, agora);
      const reqRow = await db.get(
        `SELECT id_requerimento, numero_requerimento, origem_cadastro, concorre_motorista, data_criacao
         FROM REQUERIMENTOS
         WHERE id_militar = $1 AND id_ciclo = $2
         LIMIT 1`,
        [militar.id_militar, cj.id_ciclo]
      );

      let grade = [];
      let assinatura = null;

      if (reqRow) {
        const { rows: dispRows } = await db.query(
          `SELECT dia_mes, horario_turno, marcado_disponivel, marcado_servico_ordinario, motorista
           FROM DISPONIBILIDADE_REQUERIMENTO
           WHERE id_requerimento = $1 AND ativo = TRUE`,
          [reqRow.id_requerimento]
        );
        grade = dispRows
          .filter((d) => d.marcado_disponivel || d.marcado_servico_ordinario)
          .map((d) => ({
            dia_mes: String(d.dia_mes).slice(0, 10),
            horario_turno: d.horario_turno,
            tipo: d.marcado_servico_ordinario ? 'S' : 'X'
          }));

        assinatura = await db.get(
          `SELECT id_assinatura, versao, numero_requerimento, codigo_identificador, codigo_verificador,
                  codigo_crc, hash_sha256, assinado_em, snapshot_documento
           FROM ASSINATURAS_REQUERIMENTO
           WHERE id_requerimento = $1 AND vigente = TRUE
           ORDER BY versao DESC LIMIT 1`,
          [reqRow.id_requerimento]
        );
      }

      ciclos.push({
        id_ciclo: cj.id_ciclo,
        nome_ciclo: cj.nome_ciclo,
        data_inicio: String(cj.data_inicio).slice(0, 10),
        data_fim: String(cj.data_fim).slice(0, 10),
        abertura_em: cj.abertura_em,
        fechamento_em: cj.fechamento_em,
        ativo: cj.ativo,
        status_janela: statusJanela,
        requerimento: reqRow ? {
          ...reqRow,
          concorre_motorista: Boolean(reqRow.concorre_motorista || (militar.motorista === 'Sim')),
          grade,
          assinatura
        } : null
      });
    }

    res.json({
      success: true,
      agora_servidor: agora.toISOString(),
      militar,
      configuracao,
      textos_legais: {
        referencia: TEXTO_REFERENCIA_LEGAL,
        declaracao: TEXTO_DECLARACAO_LEGAL
      },
      ciclos
    });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * POST /api/meu-requerimento/:id_ciclo/assinar
 */
requerimentoDigitalController.assinarMeuRequerimento = async (req, res) => {
  try {
    const idCiclo = Number(req.params.id_ciclo);
    const { concorre_motorista, grade, senha, aceite_declaracao } = req.body || {};

    if (!aceite_declaracao) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'É obrigatório declarar ciência e concordância com os termos da Lei Estadual nº 7.581/2014.' }
      });
    }
    if (!senha || !String(senha).trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Informe sua senha de acesso para confirmar a assinatura eletrônica.' }
      });
    }
    if (!Array.isArray(grade) || grade.filter((g) => g.tipo === 'X').length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Marque ao menos um horário disponível (X) na grade antes de assinar.' }
      });
    }

    // 1. Validar janela no relógio do servidor
    const janela = await db.get(
      `SELECT j.*, c.nome_ciclo, c.data_inicio, c.data_fim, NOW() AS agora
       FROM JANELA_REQUERIMENTO j
       JOIN CICLOS c ON c.id_ciclo = j.id_ciclo
       WHERE j.id_ciclo = $1`,
      [idCiclo]
    );
    if (!janela) {
      return res.status(403).json({
        success: false,
        error: { code: 'WINDOW_CLOSED', message: 'Nenhuma janela de liberação configurada para este ciclo.' }
      });
    }
    const statusJanela = calcularStatusJanela(janela, new Date(janela.agora));
    if (statusJanela !== 'ABERTA') {
      return res.status(403).json({
        success: false,
        error: { code: 'WINDOW_CLOSED', message: 'O prazo para envio/edição de requerimentos neste ciclo está encerrado.' }
      });
    }

    // 2. Validar senha do usuário logado
    const usuarioDb = await db.get('SELECT id, cpf, numero_ordem, password, password_hash FROM users WHERE id = $1', [req.user.id]);
    const senhaValida = await verificarSenhaUsuario(senha, usuarioDb);
    if (!senhaValida) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_PASSWORD', message: 'Senha incorreta. Assinatura eletrônica não autorizada.' }
      });
    }

    // 3. Buscar dados completos do militar autenticado
    const militar = await db.get(
      `SELECT id_militar, posto_graduacao, nome_guerra, nome_completo, cpf, matricula, numero_ordem, opm, motorista
       FROM EFETIVO
       WHERE cpf = $1 OR matricula = $2 OR numero_ordem = $2
       LIMIT 1`,
      [req.user.cpf || '', req.user.numero_ordem || '']
    );
    if (!militar) {
      return res.status(404).json({
        success: false,
        error: { code: 'MILITAR_NOT_FOUND', message: 'Cadastro militar não localizado.' }
      });
    }

    // 4. Validar itens da grade (datas dentro do ciclo e turnos válidos)
    const inicioCiclo = String(janela.data_inicio).slice(0, 10);
    const fimCiclo = String(janela.data_fim).slice(0, 10);
    const gradeLimpa = [];
    const vistos = new Set();

    for (const item of grade) {
      const dia = String(item.dia_mes || '').slice(0, 10);
      const turno = String(item.horario_turno || '').trim();
      const tipo = item.tipo === 'S' ? 'S' : 'X';
      if (!dia || dia < inicioCiclo || dia > fimCiclo) continue;
      if (!TURNOS_PERMITIDOS.has(turno)) continue;
      const chave = `${dia}|${turno}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      gradeLimpa.push({ dia_mes: dia, horario_turno: turno, tipo });
    }

    if (!gradeLimpa.some((g) => g.tipo === 'X')) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Nenhum horário disponível (X) válido dentro do período do ciclo.' }
      });
    }

    const configuracao = await obterConfiguracaoAtual();
    const motorBool = Boolean(concorre_motorista);
    const assinadoEm = new Date(janela.agora).toISOString();

    // 5. Upsert em REQUERIMENTOS + DISPONIBILIDADE_REQUERIMENTO + ASSINATURAS_REQUERIMENTO
    let reqRow = await db.get(
      'SELECT id_requerimento, numero_requerimento, origem_cadastro FROM REQUERIMENTOS WHERE id_militar = $1 AND id_ciclo = $2',
      [militar.id_militar, idCiclo]
    );

    let idRequerimento;
    let numeroRequerimento;

    if (!reqRow) {
      numeroRequerimento = await gerarNumeroRequerimento(db, new Date(janela.data_inicio).getFullYear());
      const ins = await db.query(
        `INSERT INTO REQUERIMENTOS (id_militar, id_ciclo, id_usuario_criacao, numero_requerimento, origem_cadastro, concorre_motorista)
         VALUES ($1, $2, $3, $4, 'PORTAL_WEB', $5)
         RETURNING id_requerimento`,
        [militar.id_militar, idCiclo, req.user.id, numeroRequerimento, motorBool]
      );
      idRequerimento = ins.rows[0].id_requerimento;
    } else {
      idRequerimento = reqRow.id_requerimento;
      numeroRequerimento = reqRow.numero_requerimento || await gerarNumeroRequerimento(db, new Date(janela.data_inicio).getFullYear());
      const novaOrigem = reqRow.origem_cadastro === 'PDF' ? 'MISTO' : (reqRow.origem_cadastro || 'PORTAL_WEB');
      await db.query(
        `UPDATE REQUERIMENTOS
         SET numero_requerimento = $1, origem_cadastro = $2, concorre_motorista = $3
         WHERE id_requerimento = $4`,
        [numeroRequerimento, novaOrigem, motorBool, idRequerimento]
      );
    }

    // Desmarca marcações anteriores antes de aplicar a grade atual (preservando FKs em ESCALA_PLANEJAMENTO)
    await db.query(
      `UPDATE DISPONIBILIDADE_REQUERIMENTO
       SET marcado_disponivel = FALSE, marcado_servico_ordinario = FALSE, motorista = $2
       WHERE id_requerimento = $1`,
      [idRequerimento, motorBool]
    );

    for (const item of gradeLimpa) {
      const isDisp = item.tipo === 'X';
      const isOrd = item.tipo === 'S';
      await db.query(
        `INSERT INTO DISPONIBILIDADE_REQUERIMENTO
           (id_requerimento, dia_mes, horario_turno, marcado_disponivel, marcado_servico_ordinario, ativo, motorista)
         VALUES ($1, $2, $3, $4, $5, TRUE, $6)
         ON CONFLICT (id_requerimento, dia_mes, horario_turno)
         DO UPDATE SET
           marcado_disponivel = EXCLUDED.marcado_disponivel,
           marcado_servico_ordinario = EXCLUDED.marcado_servico_ordinario,
           ativo = TRUE,
           motorista = EXCLUDED.motorista`,
        [idRequerimento, item.dia_mes, item.horario_turno, isDisp, isOrd, motorBool]
      );
    }

    // 6. Versionar e registrar assinatura eletrônica imutável
    const ultVersao = await db.get(
      'SELECT COALESCE(MAX(versao), 0)::int AS max_v FROM ASSINATURAS_REQUERIMENTO WHERE id_requerimento = $1',
      [idRequerimento]
    );
    const novaVersao = Number(ultVersao?.max_v || 0) + 1;

    await db.query(
      'UPDATE ASSINATURAS_REQUERIMENTO SET vigente = FALSE WHERE id_requerimento = $1 AND vigente = TRUE',
      [idRequerimento]
    );

    const snapshot = montarSnapshotDocumento({
      numero_requerimento: numeroRequerimento,
      militar,
      ciclo: {
        id_ciclo: idCiclo,
        nome_ciclo: janela.nome_ciclo,
        data_inicio: inicioCiclo,
        data_fim: fimCiclo
      },
      configuracao,
      concorre_motorista: motorBool,
      grade: gradeLimpa,
      assinado_em: assinadoEm
    });

    const hashSha256 = calcularHashSnapshot(snapshot);
    const codigos = gerarCodigosVerificacao(hashSha256, idRequerimento, novaVersao);
    const ipOrigem = req.ip || req.headers['x-forwarded-for'] || null;
    const userAgent = req.headers['user-agent'] || null;

    const insAssinatura = await db.query(
      `INSERT INTO ASSINATURAS_REQUERIMENTO (
        id_requerimento, versao, id_usuario_assinante, id_militar, numero_requerimento,
        codigo_identificador, codigo_verificador, codigo_crc, hash_sha256,
        snapshot_documento, assinado_em, ip_origem, user_agent, vigente
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,TRUE)
      RETURNING id_assinatura, versao, numero_requerimento, codigo_identificador, codigo_verificador, codigo_crc, hash_sha256, assinado_em, snapshot_documento`,
      [
        idRequerimento,
        novaVersao,
        req.user.id,
        militar.id_militar,
        numeroRequerimento,
        codigos.codigo_identificador,
        codigos.codigo_verificador,
        codigos.codigo_crc,
        hashSha256,
        JSON.stringify(snapshot),
        assinadoEm,
        ipOrigem,
        userAgent
      ]
    );

    await auditLog('REQUERIMENTO_ASSINADO_ELETRONICAMENTE', req.user, ipOrigem, {
      id_requerimento: idRequerimento,
      numero_requerimento: numeroRequerimento,
      versao: novaVersao,
      codigo_identificador: codigos.codigo_identificador
    });

    res.json({
      success: true,
      data: {
        id_requerimento: idRequerimento,
        numero_requerimento: numeroRequerimento,
        assinatura: insAssinatura.rows[0]
      }
    });
  } catch (e) {
    console.error('[REQUERIMENTO_DIGITAL] Erro ao assinar:', e);
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/requerimentos/:id/documento-assinado (Operador/Admin)
 */
requerimentoDigitalController.obterDocumentoAssinadoAdmin = async (req, res) => {
  try {
    const idReq = Number(req.params.id);
    const assinatura = await db.get(
      `SELECT id_assinatura, id_requerimento, versao, numero_requerimento, codigo_identificador,
              codigo_verificador, codigo_crc, hash_sha256, assinado_em, snapshot_documento
       FROM ASSINATURAS_REQUERIMENTO
       WHERE id_requerimento = $1 AND vigente = TRUE
       ORDER BY versao DESC LIMIT 1`,
      [idReq]
    );
    if (!assinatura) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Este requerimento não possui assinatura eletrônica digital.' }
      });
    }
    res.json({ success: true, data: assinatura });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/public/verificar-requerimento
 */
requerimentoDigitalController.verificarAutenticidadePublica = async (req, res) => {
  try {
    const { identificador, verificador, crc, hash } = req.query || {};
    let row = null;

    if (hash && String(hash).trim().length === 64) {
      row = await db.get(
        `SELECT numero_requerimento, versao, codigo_identificador, codigo_verificador, codigo_crc,
                hash_sha256, assinado_em, vigente, snapshot_documento
         FROM ASSINATURAS_REQUERIMENTO
         WHERE hash_sha256 = $1
         LIMIT 1`,
        [String(hash).trim()]
      );
    } else if (identificador && verificador && crc) {
      row = await db.get(
        `SELECT numero_requerimento, versao, codigo_identificador, codigo_verificador, codigo_crc,
                hash_sha256, assinado_em, vigente, snapshot_documento
         FROM ASSINATURAS_REQUERIMENTO
         WHERE codigo_identificador = $1 AND codigo_verificador = $2 AND codigo_crc = $3
         LIMIT 1`,
        [String(identificador).trim(), String(verificador).trim(), String(crc).trim()]
      );
    } else {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Informe identificador, verificador e CRC (ou hash SHA-256) para conferência.' }
      });
    }

    if (!row) {
      return res.status(404).json({
        success: false,
        autentico: false,
        error: { code: 'NOT_FOUND', message: 'Documento não localizado ou códigos de verificação inválidos.' }
      });
    }

    const snap = typeof row.snapshot_documento === 'string'
      ? JSON.parse(row.snapshot_documento)
      : row.snapshot_documento;
    const hashRecalculado = calcularHashSnapshot(snap);
    const integridadeIntacta = hashRecalculado === String(row.hash_sha256).trim();

    res.json({
      success: true,
      autentico: integridadeIntacta,
      integridade_intacta: integridadeIntacta,
      vigente: row.vigente,
      dados: {
        numero_requerimento: row.numero_requerimento,
        versao: row.versao,
        assinado_em: row.assinado_em,
        codigo_identificador: row.codigo_identificador,
        codigo_verificador: row.codigo_verificador,
        codigo_crc: row.codigo_crc,
        hash_sha256: row.hash_sha256,
        assinante: {
          nome_completo: snap?.militar?.nome_completo,
          posto_graduacao: snap?.militar?.posto_graduacao,
          matricula: snap?.militar?.matricula,
          opm: snap?.militar?.opm
        },
        ciclo: snap?.ciclo?.nome_ciclo,
        comandante_destinatario: snap?.institucional?.comandante_nome
      }
    });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

module.exports = requerimentoDigitalController;
