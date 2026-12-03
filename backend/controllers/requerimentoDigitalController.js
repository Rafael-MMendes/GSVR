'use strict';

const db = require('../db');
const { auditLog } = require('../utils/helpers');
const CycleEngine = require('../services/CycleEngine');
const {
  TEXTO_DECLARACAO_LEGAL,
  TEXTO_DECLARACAO_EXCLUSAO,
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

const MESES_NOMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const requerimentoDigitalController = {};

function formatarMesReferenciaExtenso(mesRef) {
  const [anoStr, mesStr] = String(mesRef || '').split('-');
  const mesIdx = Number(mesStr) - 1;
  if (!anoStr || mesIdx < 0 || mesIdx > 11) return String(mesRef || '');
  return `${MESES_NOMES[mesIdx]}/${anoStr}`;
}

function obterLimitesMes(mesRef) {
  const [anoStr, mesStr] = String(mesRef || '').split('-');
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  const ultimoDia = new Date(ano, mes, 0).getDate();
  return {
    ano,
    mes,
    ultimoDia,
    data_inicio: `${anoStr}-${mesStr}-01`,
    data_fim: `${anoStr}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`
  };
}

/**
 * Localiza na tabela CICLOS os dois ciclos operacionais que cobrem um Mês de Referência (YYYY-MM).
 */
async function localizarCiclosDoMes(mesRef) {
  const { ano, mes } = obterLimitesMes(mesRef);
  const engine = await CycleEngine.fromDatabase(db);
  const boundsAnterior = engine.getCycleBoundsAnterior(ano, mes);
  const boundsCorrente = engine.getCycleBoundsCorrente(ano, mes);

  const cicloAnterior = await db.get(
    `SELECT id_ciclo, TO_CHAR(data_inicio, 'DD/MM/YYYY') || ' a ' || TO_CHAR(data_fim, 'DD/MM/YYYY') AS nome_ciclo,
            TO_CHAR(data_inicio, 'YYYY-MM-DD') AS data_inicio, TO_CHAR(data_fim, 'YYYY-MM-DD') AS data_fim, status
     FROM CICLOS
     WHERE data_inicio = $1::date AND data_fim = $2::date
     LIMIT 1`,
    [boundsAnterior.inicio, boundsAnterior.fim]
  );

  const cicloCorrente = await db.get(
    `SELECT id_ciclo, TO_CHAR(data_inicio, 'DD/MM/YYYY') || ' a ' || TO_CHAR(data_fim, 'DD/MM/YYYY') AS nome_ciclo,
            TO_CHAR(data_inicio, 'YYYY-MM-DD') AS data_inicio, TO_CHAR(data_fim, 'YYYY-MM-DD') AS data_fim, status
     FROM CICLOS
     WHERE data_inicio = $1::date AND data_fim = $2::date
     LIMIT 1`,
    [boundsCorrente.inicio, boundsCorrente.fim]
  );

  return { engine, boundsAnterior, boundsCorrente, cicloAnterior, cicloCorrente };
}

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
 * Lista todas as janelas configuradas por Mês de Referência (YYYY-MM).
 */
requerimentoDigitalController.listarJanelas = async (req, res) => {
  try {
    const agoraRes = await db.get('SELECT NOW() AS agora');
    const agora = agoraRes?.agora ? new Date(agoraRes.agora) : new Date();

    const { rows } = await db.query(`
      SELECT
        j.id_janela,
        j.mes_referencia,
        j.id_ciclo_anterior,
        j.id_ciclo_corrente,
        j.abertura_em,
        j.fechamento_em,
        COALESCE(j.ativo, FALSE) AS ativo,
        j.updated_at,
        TO_CHAR(ca.data_inicio, 'DD/MM/YYYY') || ' a ' || TO_CHAR(ca.data_fim, 'DD/MM/YYYY') AS ciclo_anterior_nome,
        TO_CHAR(cc.data_inicio, 'DD/MM/YYYY') || ' a ' || TO_CHAR(cc.data_fim, 'DD/MM/YYYY') AS ciclo_corrente_nome,
        (SELECT COUNT(DISTINCT ar.id_militar)::int FROM ASSINATURAS_REQUERIMENTO ar WHERE ar.mes_referencia = j.mes_referencia AND ar.vigente = TRUE) AS total_portal
      FROM JANELA_REQUERIMENTO j
      LEFT JOIN CICLOS ca ON ca.id_ciclo = j.id_ciclo_anterior
      LEFT JOIN CICLOS cc ON cc.id_ciclo = j.id_ciclo_corrente
      WHERE j.mes_referencia IS NOT NULL
      ORDER BY j.mes_referencia DESC
    `);

    const dados = rows.map((r) => ({
      ...r,
      mes_label: formatarMesReferenciaExtenso(r.mes_referencia),
      status_janela: calcularStatusJanela(r, agora)
    }));

    res.json({ success: true, agora_servidor: agora.toISOString(), data: dados });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * PUT /api/requerimentos/janelas/:mes_referencia
 * Configura/libera a janela para um Mês de Referência (YYYY-MM).
 * REGRA OBRIGATÓRIA: exige que os 2 ciclos operacionais que cobrem o mês já estejam cadastrados em CICLOS.
 */
requerimentoDigitalController.salvarJanela = async (req, res) => {
  try {
    const mesReferencia = String(req.params.mes_referencia || req.body?.mes_referencia || '').trim();
    const { abertura_em, fechamento_em, ativo } = req.body || {};

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesReferencia)) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mês de referência inválido. Use o formato YYYY-MM (ex.: 2026-12).' }
      });
    }
    if (!abertura_em || !fechamento_em) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Data/hora de abertura e fechamento são obrigatórias.' }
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

    // Validação obrigatória: os 2 ciclos que cobrem o mês devem existir em CICLOS
    const { boundsAnterior, boundsCorrente, cicloAnterior, cicloCorrente } = await localizarCiclosDoMes(mesReferencia);
    const faltantes = [];
    if (!cicloAnterior) faltantes.push(`${boundsAnterior.inicio} a ${boundsAnterior.fim}`);
    if (!cicloCorrente) faltantes.push(`${boundsCorrente.inicio} a ${boundsCorrente.fim}`);

    if (faltantes.length > 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'CYCLES_MISSING',
          message: `Não é possível liberar o requerimento para ${formatarMesReferenciaExtenso(mesReferencia)}. Cadastre antes o(s) ciclo(s): ${faltantes.join(' e ')}.`
        }
      });
    }

    await db.query(`
      INSERT INTO JANELA_REQUERIMENTO (
        mes_referencia, id_ciclo, id_ciclo_anterior, id_ciclo_corrente,
        abertura_em, fechamento_em, ativo, atualizado_por, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)
      ON CONFLICT (mes_referencia) WHERE mes_referencia IS NOT NULL DO UPDATE SET
        id_ciclo = EXCLUDED.id_ciclo,
        id_ciclo_anterior = EXCLUDED.id_ciclo_anterior,
        id_ciclo_corrente = EXCLUDED.id_ciclo_corrente,
        abertura_em = EXCLUDED.abertura_em,
        fechamento_em = EXCLUDED.fechamento_em,
        ativo = EXCLUDED.ativo,
        atualizado_por = EXCLUDED.atualizado_por,
        updated_at = CURRENT_TIMESTAMP
    `, [
      mesReferencia,
      cicloCorrente.id_ciclo,
      cicloAnterior.id_ciclo,
      cicloCorrente.id_ciclo,
      dtAbertura,
      dtFechamento,
      Boolean(ativo),
      req.user?.id || null
    ]);

    await auditLog('JANELA_REQUERIMENTO_SALVA', req.user, req.ip, {
      mes_referencia: mesReferencia,
      id_ciclo_anterior: cicloAnterior.id_ciclo,
      id_ciclo_corrente: cicloCorrente.id_ciclo,
      ativo: Boolean(ativo)
    });

    const janela = await db.get('SELECT * FROM JANELA_REQUERIMENTO WHERE mes_referencia = $1', [mesReferencia]);
    res.json({
      success: true,
      data: {
        ...janela,
        mes_label: formatarMesReferenciaExtenso(mesReferencia),
        status_janela: calcularStatusJanela(janela, new Date())
      }
    });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/meu-requerimento/status
 * Retorna janelas por Mês de Referência (YYYY-MM) com grade completa do mês (01..28/29/30/31).
 */
requerimentoDigitalController.obterMeuStatus = async (req, res) => {
  try {
    const militar = await db.get(
      `SELECT id_militar, posto_graduacao, nome_guerra, nome_completo, cpf, matricula, numero_ordem, rgpm, opm, motorista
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

    const { rows: janelasRows } = await db.query(`
      SELECT id_janela, mes_referencia, id_ciclo_anterior, id_ciclo_corrente,
             abertura_em, fechamento_em, COALESCE(ativo, FALSE) AS ativo
      FROM JANELA_REQUERIMENTO
      WHERE mes_referencia IS NOT NULL
      ORDER BY mes_referencia DESC
    `);

    const meses = [];
    for (const j of janelasRows) {
      const limites = obterLimitesMes(j.mes_referencia);
      const statusJanela = calcularStatusJanela(j, agora);

      // Consolida disponibilidades (X, S e D) do militar dentro do mês inteiro (01..ultimoDia)
      const { rows: dispRows } = await db.query(
        `SELECT TO_CHAR(dr.dia_mes, 'YYYY-MM-DD') AS dia_mes,
                dr.horario_turno, dr.marcado_disponivel, dr.marcado_servico_ordinario, dr.ativo, dr.motorista,
                r.numero_requerimento, r.concorre_motorista, r.origem_cadastro
         FROM DISPONIBILIDADE_REQUERIMENTO dr
         JOIN REQUERIMENTOS r ON r.id_requerimento = dr.id_requerimento
         WHERE r.id_militar = $1
           AND dr.dia_mes BETWEEN $2::date AND $3::date`,
        [militar.id_militar, limites.data_inicio, limites.data_fim]
      );

      const grade = dispRows
        .filter((d) => d.marcado_disponivel || d.marcado_servico_ordinario || d.ativo === false)
        .map((d) => ({
          dia_mes: d.dia_mes,
          horario_turno: d.horario_turno,
          tipo: d.ativo === false ? 'D' : d.marcado_servico_ordinario ? 'S' : 'X'
        }));

      const { rows: escaladosRows } = await db.query(
        `SELECT DISTINCT TO_CHAR(data_servico, 'YYYY-MM-DD') AS dia_mes
         FROM ESCALA_PLANEJAMENTO
         WHERE id_militar = $1
           AND data_servico BETWEEN $2::date AND $3::date`,
        [militar.id_militar, limites.data_inicio, limites.data_fim]
      );
      const diasEscalados = escaladosRows.map((r) => r.dia_mes);

      const assinatura = await db.get(
        `SELECT id_assinatura, versao, numero_requerimento, codigo_identificador, codigo_verificador,
                codigo_crc, hash_sha256, assinado_em, snapshot_documento,
                COALESCE(tipo_requerimento, 'INCLUSAO') AS tipo_requerimento
         FROM ASSINATURAS_REQUERIMENTO
         WHERE id_militar = $1 AND mes_referencia = $2 AND vigente = TRUE
           AND COALESCE(tipo_requerimento, 'INCLUSAO') = 'INCLUSAO'
         ORDER BY versao DESC LIMIT 1`,
        [militar.id_militar, j.mes_referencia]
      );

      const { rows: assinaturasExclusao } = await db.query(
        `SELECT id_assinatura, versao, numero_requerimento, codigo_identificador, codigo_verificador,
                codigo_crc, hash_sha256, assinado_em, snapshot_documento, tipo_requerimento, motivo_desistencia
         FROM ASSINATURAS_REQUERIMENTO
         WHERE id_militar = $1 AND mes_referencia = $2 AND vigente = TRUE
           AND tipo_requerimento = 'EXCLUSAO'
         ORDER BY assinado_em DESC`,
        [militar.id_militar, j.mes_referencia]
      );

      const concorreMot = assinatura
        ? Boolean((typeof assinatura.snapshot_documento === 'string' ? JSON.parse(assinatura.snapshot_documento) : assinatura.snapshot_documento)?.concorre_motorista)
        : Boolean(dispRows.some((d) => d.concorre_motorista || d.motorista) || militar.motorista === 'Sim');

      meses.push({
        mes_referencia: j.mes_referencia,
        mes_label: formatarMesReferenciaExtenso(j.mes_referencia),
        data_inicio: limites.data_inicio,
        data_fim: limites.data_fim,
        abertura_em: j.abertura_em,
        fechamento_em: j.fechamento_em,
        ativo: j.ativo,
        status_janela: statusJanela,
        dias_escalados: diasEscalados,
        requerimento: (grade.length > 0 || assinatura || assinaturasExclusao.length > 0) ? {
          numero_requerimento: assinatura?.numero_requerimento || dispRows[0]?.numero_requerimento || null,
          concorre_motorista: concorreMot,
          grade,
          assinatura,
          assinaturas_exclusao: assinaturasExclusao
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
        declaracao: TEXTO_DECLARACAO_LEGAL,
        declaracao_exclusao: TEXTO_DECLARACAO_EXCLUSAO
      },
      meses
    });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * POST /api/meu-requerimento/:mes_referencia/assinar
 * Assina o requerimento mensal (01..ultimoDia), gera 1 número único e 1 assinatura,
 * e fragmenta os dias nos 2 ciclos operacionais (anterior e corrente) via CycleEngine.
 */
requerimentoDigitalController.assinarMeuRequerimento = async (req, res) => {
  try {
    const mesReferencia = String(req.params.mes_referencia || '').trim();
    const { concorre_motorista, grade, senha, aceite_declaracao } = req.body || {};

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesReferencia)) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mês de referência inválido.' }
      });
    }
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

    // 1. Validar janela aberta no relógio do servidor (global OU liberação individual)
    const janela = await db.get(
      `SELECT *, NOW() AS agora FROM JANELA_REQUERIMENTO WHERE mes_referencia = $1`,
      [mesReferencia]
    );
    const janelaGlobalAberta = janela && calcularStatusJanela(janela, new Date(janela.agora)) === 'ABERTA';

    // 2. Validar senha do usuário logado
    const usuarioDb = await db.get('SELECT id, cpf, numero_ordem, password, password_hash, origem_autenticacao FROM users WHERE id = $1', [req.user.id]);
    const senhaValida = await verificarSenhaUsuario(senha, usuarioDb);
    if (!senhaValida) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_PASSWORD', message: 'Senha incorreta. Assinatura eletrônica não autorizada.' }
      });
    }

    // 3. Buscar militar autenticado
    const militar = await db.get(
      `SELECT id_militar, posto_graduacao, nome_guerra, nome_completo, cpf, matricula, numero_ordem, rgpm, opm, motorista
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

    if (!janelaGlobalAberta) {
      const excecaoIndividual = await db.get(
        `SELECT id_liberacao FROM LIBERACAO_INDIVIDUAL_REQUERIMENTO
         WHERE mes_referencia = $1 AND id_militar = $2 AND status = 'ABERTA'
           AND NOW() BETWEEN data_abertura AND data_fechamento`,
        [mesReferencia, militar.id_militar]
      );
      if (!excecaoIndividual) {
        return res.status(403).json({
          success: false,
          error: { code: 'WINDOW_CLOSED', message: 'O prazo para envio/edição de requerimentos neste mês está encerrado.' }
        });
      }
    }

    // 4. Validar dias dentro do mês de referência (01..ultimoDia)
    const limites = obterLimitesMes(mesReferencia);
    const engine = await CycleEngine.fromDatabase(db);
    const gradeLimpa = [];
    const vistos = new Set();

    for (const item of grade) {
      const dia = String(item.dia_mes || '').slice(0, 10);
      const turno = String(item.horario_turno || '').trim();
      const tipo = item.tipo === 'S' ? 'S' : 'X';
      if (!dia || dia < limites.data_inicio || dia > limites.data_fim) continue;
      if (!TURNOS_PERMITIDOS.has(turno)) continue;
      const chave = `${dia}|${turno}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      gradeLimpa.push({ dia_mes: dia, horario_turno: turno, tipo });
    }

    if (!gradeLimpa.some((g) => g.tipo === 'X')) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Nenhum horário disponível (X) válido dentro do mês de referência.' }
      });
    }

    const configuracao = await obterConfiguracaoAtual();
    const motorBool = Boolean(concorre_motorista);
    const assinadoEm = new Date(janela.agora).toISOString();

    // 5. Número único do requerimento para o mês
    const assinaturaAnterior = await db.get(
      `SELECT numero_requerimento, versao FROM ASSINATURAS_REQUERIMENTO
       WHERE id_militar = $1 AND mes_referencia = $2
       ORDER BY versao DESC LIMIT 1`,
      [militar.id_militar, mesReferencia]
    );
    const numeroRequerimento = assinaturaAnterior?.numero_requerimento || await gerarNumeroRequerimento(db, limites.ano);
    const novaVersao = Number(assinaturaAnterior?.versao || 0) + 1;

    // 6. Fragmentar dias do mês nos 2 ciclos vinculados (anterior: 01..15, corrente: 16..31)
    const itensAnterior = [];
    const itensCorrente = [];
    for (const item of gradeLimpa) {
      const diaNum = Number(item.dia_mes.slice(8, 10));
      if (engine.getSegmento(diaNum) === 'anterior') itensAnterior.push(item);
      else itensCorrente.push(item);
    }

    const paresCiclo = [
      { idCiclo: janela.id_ciclo_anterior, itens: itensAnterior },
      { idCiclo: janela.id_ciclo_corrente, itens: itensCorrente }
    ];

    let idRequerimentoPrincipal = null;
    let emTransacao = false;
    await db.query('BEGIN');
    emTransacao = true;

    for (const par of paresCiclo) {
      if (!par.idCiclo) continue;
      let reqRow = await db.get(
        'SELECT id_requerimento, origem_cadastro FROM REQUERIMENTOS WHERE id_militar = $1 AND id_ciclo = $2',
        [militar.id_militar, par.idCiclo]
      );

      let idReq;
      if (!reqRow) {
        if (par.itens.length === 0) continue;
        const ins = await db.query(
          `INSERT INTO REQUERIMENTOS (id_militar, id_ciclo, id_usuario_criacao, numero_requerimento, origem_cadastro, concorre_motorista, mes_referencia)
           VALUES ($1, $2, $3, $4, 'PORTAL_WEB', $5, $6)
           RETURNING id_requerimento`,
          [militar.id_militar, par.idCiclo, req.user.id, numeroRequerimento, motorBool, mesReferencia]
        );
        idReq = ins.rows[0].id_requerimento;
      } else {
        idReq = reqRow.id_requerimento;
        const novaOrigem = reqRow.origem_cadastro === 'PDF' ? 'MISTO' : (reqRow.origem_cadastro || 'PORTAL_WEB');
        await db.query(
          `UPDATE REQUERIMENTOS
           SET numero_requerimento = $1, origem_cadastro = $2, concorre_motorista = $3, mes_referencia = $4
           WHERE id_requerimento = $5`,
          [numeroRequerimento, novaOrigem, motorBool, mesReferencia, idReq]
        );
      }

      if (!idRequerimentoPrincipal) idRequerimentoPrincipal = idReq;

      // Limpa marcações anteriores apenas dentro deste mês de referência
      await db.query(
        `UPDATE DISPONIBILIDADE_REQUERIMENTO
         SET marcado_disponivel = FALSE, marcado_servico_ordinario = FALSE, motorista = $2
         WHERE id_requerimento = $1 AND dia_mes BETWEEN $3::date AND $4::date`,
        [idReq, motorBool, limites.data_inicio, limites.data_fim]
      );

      for (const item of par.itens) {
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
          [idReq, item.dia_mes, item.horario_turno, item.tipo === 'X', item.tipo === 'S', motorBool]
        );
      }
    }

    // 7. Registrar assinatura eletrônica única para o mês inteiro (apenas INCLUSAO)
    await db.query(
      `UPDATE ASSINATURAS_REQUERIMENTO
       SET vigente = FALSE
       WHERE id_militar = $1 AND mes_referencia = $2 AND vigente = TRUE
         AND COALESCE(tipo_requerimento, 'INCLUSAO') = 'INCLUSAO'`,
      [militar.id_militar, mesReferencia]
    );

    const snapshot = montarSnapshotDocumento({
      numero_requerimento: numeroRequerimento,
      militar,
      ciclo: {
        id_ciclo: janela.id_ciclo_corrente,
        nome_ciclo: formatarMesReferenciaExtenso(mesReferencia),
        mes_referencia: mesReferencia,
        data_inicio: limites.data_inicio,
        data_fim: limites.data_fim
      },
      configuracao,
      concorre_motorista: motorBool,
      grade: gradeLimpa,
      assinado_em: assinadoEm
    });

    const hashSha256 = calcularHashSnapshot(snapshot);
    const codigos = gerarCodigosVerificacao(hashSha256, idRequerimentoPrincipal || 1, novaVersao);
    const ipOrigem = req.ip || req.headers['x-forwarded-for'] || null;
    const userAgent = req.headers['user-agent'] || null;

    const insAssinatura = await db.query(
      `INSERT INTO ASSINATURAS_REQUERIMENTO (
        id_requerimento, versao, id_usuario_assinante, id_militar, numero_requerimento, mes_referencia,
        codigo_identificador, codigo_verificador, codigo_crc, hash_sha256,
        snapshot_documento, assinado_em, ip_origem, user_agent, vigente
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,TRUE)
      RETURNING id_assinatura, versao, numero_requerimento, mes_referencia, codigo_identificador, codigo_verificador, codigo_crc, hash_sha256, assinado_em, snapshot_documento`,
      [
        idRequerimentoPrincipal,
        novaVersao,
        req.user.id,
        militar.id_militar,
        numeroRequerimento,
        mesReferencia,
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

    await db.query('COMMIT');
    emTransacao = false;

    await auditLog('REQUERIMENTO_ASSINADO_ELETRONICAMENTE', req.user, ipOrigem, {
      id_requerimento: idRequerimentoPrincipal,
      mes_referencia: mesReferencia,
      numero_requerimento: numeroRequerimento,
      versao: novaVersao
    });

    res.json({
      success: true,
      data: {
        id_requerimento: idRequerimentoPrincipal,
        numero_requerimento: numeroRequerimento,
        assinatura: insAssinatura.rows[0]
      }
    });
  } catch (e) {
    if (typeof emTransacao !== 'undefined' && emTransacao) {
      await db.query('ROLLBACK').catch(() => {});
    }
    console.error('[REQUERIMENTO_DIGITAL] Erro ao assinar:', e);
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * POST /api/meu-requerimento/:mes_referencia/exclusao/assinar
 * Assina um Requerimento Digital de Exclusão de Disponibilidade (Desistência D).
 * Permitido a qualquer momento para dias futuros em que o militar estava voluntário (X) e não foi escalado.
 */
requerimentoDigitalController.assinarExclusaoRequerimento = async (req, res) => {
  try {
    const mesReferencia = String(req.params.mes_referencia || '').trim();
    const { itens_exclusao, motivo_desistencia, senha, aceite_declaracao } = req.body || {};

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesReferencia)) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mês de referência inválido.' }
      });
    }

    const motivoLimpo = String(motivo_desistencia || '').trim();
    if (motivoLimpo.length < 10) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Informe o motivo da desistência com pelo menos 10 caracteres.' }
      });
    }

    if (!aceite_declaracao) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'É obrigatório confirmar a declaração de desistência antes de assinar.' }
      });
    }

    if (!senha || !String(senha).trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Informe sua senha de acesso para confirmar a assinatura eletrônica.' }
      });
    }

    if (!Array.isArray(itens_exclusao) || itens_exclusao.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Selecione ao menos um dia/turno para desistência (D).' }
      });
    }

    // 1. Validar senha do usuário logado
    const usuarioDb = await db.get('SELECT id, cpf, numero_ordem, password, password_hash, origem_autenticacao FROM users WHERE id = $1', [req.user.id]);
    const senhaValida = await verificarSenhaUsuario(senha, usuarioDb);
    if (!senhaValida) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_PASSWORD', message: 'Senha incorreta. Assinatura eletrônica não autorizada.' }
      });
    }

    // 2. Buscar militar autenticado
    const militar = await db.get(
      `SELECT id_militar, posto_graduacao, nome_guerra, nome_completo, cpf, matricula, numero_ordem, rgpm, opm, motorista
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

    if (!janelaGlobalAberta) {
      const excecaoIndividual = await db.get(
        `SELECT id_liberacao FROM LIBERACAO_INDIVIDUAL_REQUERIMENTO
         WHERE mes_referencia = $1 AND id_militar = $2 AND status = 'ABERTA'
           AND NOW() BETWEEN data_abertura AND data_fechamento`,
        [mesReferencia, militar.id_militar]
      );
      if (!excecaoIndividual) {
        return res.status(403).json({
          success: false,
          error: { code: 'WINDOW_CLOSED', message: 'O prazo para envio/edição de requerimentos neste mês está encerrado.' }
        });
      }
    }

    // 3. Relógio do servidor e limites do mês
    const relogio = await db.get(`SELECT NOW() AS agora, TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD') AS hoje`);
    const hojeStr = relogio?.hoje || new Date().toISOString().slice(0, 10);
    const assinadoEm = relogio?.agora ? new Date(relogio.agora).toISOString() : new Date().toISOString();
    const limites = obterLimitesMes(mesReferencia);

    const itensLimpos = [];
    const vistos = new Set();
    for (const item of itens_exclusao) {
      const dia = String(item.dia_mes || '').slice(0, 10);
      const turno = String(item.horario_turno || '').trim();
      if (!dia || dia < limites.data_inicio || dia > limites.data_fim) continue;
      if (!TURNOS_PERMITIDOS.has(turno)) continue;
      if (dia <= hojeStr) {
        return res.status(400).json({
          success: false,
          error: { code: 'PAST_DATE_BLOCKED', message: `Não é permitido desistir de datas passadas ou do dia atual (${dia}).` }
        });
      }
      const chave = `${dia}|${turno}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      itensLimpos.push({ dia_mes: dia, horario_turno: turno, tipo: 'D' });
    }

    if (itensLimpos.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Nenhum dia/turno válido dentro do mês de referência foi selecionado para exclusão.' }
      });
    }

    // 4. Bloquear desistência em dias nos quais o militar já está escalado
    const datasSolicitadas = [...new Set(itensLimpos.map((i) => i.dia_mes))];
    const { rows: escalados } = await db.query(
      `SELECT DISTINCT TO_CHAR(data_servico, 'YYYY-MM-DD') AS dia_mes
       FROM ESCALA_PLANEJAMENTO
       WHERE id_militar = $1 AND data_servico = ANY($2::date[])`,
      [militar.id_militar, datasSolicitadas]
    );
    if (escalados.length > 0) {
      const listaDias = escalados.map((e) => e.dia_mes.split('-').reverse().join('/')).join(', ');
      return res.status(409).json({
        success: false,
        error: {
          code: 'DAY_ALREADY_SCHEDULED',
          message: `Não é possível desistir do(s) dia(s) ${listaDias}, pois você já se encontra escalado. Procure a administração do GSVR.`
        }
      });
    }

    // 5. Atualizar DISPONIBILIDADE_REQUERIMENTO marcando ativo = FALSE e marcado_disponivel = FALSE
    let idRequerimentoRef = null;
    const itensEfetivados = [];
    for (const item of itensLimpos) {
      const upd = await db.query(
        `UPDATE DISPONIBILIDADE_REQUERIMENTO dr
         SET marcado_disponivel = FALSE,
             ativo = FALSE,
             observacoes = $4
         FROM REQUERIMENTOS r
         WHERE dr.id_requerimento = r.id_requerimento
           AND r.id_militar = $1
           AND dr.dia_mes = $2::date
           AND dr.horario_turno = $3
           AND dr.marcado_disponivel = TRUE
           AND dr.ativo = TRUE
         RETURNING dr.id_requerimento`,
        [militar.id_militar, item.dia_mes, item.horario_turno, motivoLimpo]
      );
      if (upd.rows && upd.rows.length > 0) {
        if (!idRequerimentoRef) idRequerimentoRef = upd.rows[0].id_requerimento;
        itensEfetivados.push(item);
      }
    }

    if (itensEfetivados.length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'NO_ACTIVE_SLOTS',
          message: 'Nenhum dos horários selecionados encontra-se ativo como disponível (X) para exclusão.'
        }
      });
    }

    // 6. Gerar número único, snapshot canônico e assinatura eletrônica de EXCLUSAO
    const configuracao = await obterConfiguracaoAtual();
    const numeroRequerimento = await gerarNumeroRequerimento(db, limites.ano);
    const versaoRow = await db.get(
      `SELECT COALESCE(MAX(versao), 0)::int AS max_versao
       FROM ASSINATURAS_REQUERIMENTO
       WHERE id_militar = $1 AND mes_referencia = $2 AND tipo_requerimento = 'EXCLUSAO'`,
      [militar.id_militar, mesReferencia]
    );
    const novaVersao = Number(versaoRow?.max_versao || 0) + 1;

    const snapshot = montarSnapshotDocumento({
      numero_requerimento: numeroRequerimento,
      tipo_requerimento: 'EXCLUSAO',
      motivo_desistencia: motivoLimpo,
      militar,
      ciclo: {
        id_ciclo: 0,
        nome_ciclo: formatarMesReferenciaExtenso(mesReferencia),
        mes_referencia: mesReferencia,
        data_inicio: limites.data_inicio,
        data_fim: limites.data_fim
      },
      configuracao,
      concorre_motorista: militar.motorista === 'Sim',
      grade: itensEfetivados,
      assinado_em: assinadoEm
    });

    const hashSha256 = calcularHashSnapshot(snapshot);
    const codigos = gerarCodigosVerificacao(hashSha256, (idRequerimentoRef || 1) + 50000, novaVersao);
    const ipOrigem = req.ip || req.headers['x-forwarded-for'] || null;
    const userAgent = req.headers['user-agent'] || null;

    const insAssinatura = await db.query(
      `INSERT INTO ASSINATURAS_REQUERIMENTO (
        id_requerimento, versao, id_usuario_assinante, id_militar, numero_requerimento, mes_referencia,
        tipo_requerimento, motivo_desistencia,
        codigo_identificador, codigo_verificador, codigo_crc, hash_sha256,
        snapshot_documento, assinado_em, ip_origem, user_agent, vigente
      ) VALUES ($1,$2,$3,$4,$5,$6,'EXCLUSAO',$7,$8,$9,$10,$11,$12,$13,$14,$15,TRUE)
      RETURNING id_assinatura, versao, numero_requerimento, mes_referencia, tipo_requerimento, motivo_desistencia,
                codigo_identificador, codigo_verificador, codigo_crc, hash_sha256, assinado_em, snapshot_documento`,
      [
        idRequerimentoRef,
        novaVersao,
        req.user.id,
        militar.id_militar,
        numeroRequerimento,
        mesReferencia,
        motivoLimpo,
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

    await auditLog('REQUERIMENTO_EXCLUSAO_ASSINADO', req.user, ipOrigem, {
      id_requerimento: idRequerimentoRef,
      mes_referencia: mesReferencia,
      numero_requerimento: numeroRequerimento,
      quantidade_turnos: itensEfetivados.length,
      motivo_desistencia: motivoLimpo
    });

    res.json({
      success: true,
      data: {
        id_requerimento: idRequerimentoRef,
        numero_requerimento: numeroRequerimento,
        assinatura: insAssinatura.rows[0]
      }
    });
  } catch (e) {
    console.error('[REQUERIMENTO_DIGITAL] Erro ao assinar exclusão:', e);
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/requerimentos/:id/documento-assinado (Operador/Admin)
 */
requerimentoDigitalController.obterDocumentoAssinadoAdmin = async (req, res) => {
  try {
    const idReq = Number(req.params.id);
    const reqInfo = await db.get('SELECT id_militar, numero_requerimento, mes_referencia FROM REQUERIMENTOS WHERE id_requerimento = $1', [idReq]);
    const assinatura = await db.get(
      `SELECT id_assinatura, id_requerimento, versao, numero_requerimento, mes_referencia, codigo_identificador,
              codigo_verificador, codigo_crc, hash_sha256, assinado_em, snapshot_documento
       FROM ASSINATURAS_REQUERIMENTO
       WHERE (id_requerimento = $1 OR ($2::text IS NOT NULL AND numero_requerimento = $2)) AND vigente = TRUE
       ORDER BY versao DESC LIMIT 1`,
      [idReq, reqInfo?.numero_requerimento || null]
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
        comandante_destinatario: snap?.institucional?.comandante_nome,
        tipo_requerimento: snap?.tipo_requerimento || 'INCLUSAO',
        motivo_desistencia: snap?.motivo_desistencia || null
      }
    });
  } catch (e) {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/requerimentos/janelas/:mes_referencia/excecoes
 * Lista liberações individuais de um mês de referência.
 */
requerimentoDigitalController.listarLiberacoesIndividuais = async (req, res) => {
  try {
    const mesReferencia = String(req.params.mes_referencia || '').trim();
    const { rows } = await db.query(
      `SELECT l.*, e.posto_graduacao, e.nome_guerra, e.nome_completo, e.matricula, e.cpf
       FROM LIBERACAO_INDIVIDUAL_REQUERIMENTO l
       JOIN EFETIVO e ON e.id_militar = l.id_militar
       WHERE l.mes_referencia = $1
       ORDER BY l.atualizado_em DESC`,
      [mesReferencia]
    );
    res.json({ success: true, data: rows });
  } catch (e) {
    console.error('[LIBERACAO_INDIVIDUAL] Erro ao listar:', e);
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * PUT /api/requerimentos/janelas/:mes_referencia/excecoes
 * Cria ou atualiza liberação individual para um militar no mês de referência.
 */
requerimentoDigitalController.salvarLiberacaoIndividual = async (req, res) => {
  try {
    const mesReferencia = String(req.params.mes_referencia || '').trim();
    const { id_militar, data_abertura, data_fechamento, status, motivo } = req.body || {};

    if (!mesReferencia || !id_militar || !data_abertura || !data_fechamento) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Informe mes_referencia, id_militar, data_abertura e data_fechamento.' }
      });
    }

    const statusFinal = status === 'ENCERRADA' ? 'ENCERRADA' : 'ABERTA';
    const { rows } = await db.query(
      `INSERT INTO LIBERACAO_INDIVIDUAL_REQUERIMENTO
         (mes_referencia, id_militar, data_abertura, data_fechamento, status, motivo, id_usuario_liberacao)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (mes_referencia, id_militar)
       DO UPDATE SET
         data_abertura = EXCLUDED.data_abertura,
         data_fechamento = EXCLUDED.data_fechamento,
         status = EXCLUDED.status,
         motivo = EXCLUDED.motivo,
         id_usuario_liberacao = EXCLUDED.id_usuario_liberacao,
         atualizado_em = NOW()
       RETURNING *`,
      [mesReferencia, Number(id_militar), data_abertura, data_fechamento, statusFinal, motivo || null, req.user.id]
    );

    res.json({ success: true, data: rows[0] });
  } catch (e) {
    console.error('[LIBERACAO_INDIVIDUAL] Erro ao salvar:', e);
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * DELETE /api/requerimentos/janelas/:mes_referencia/excecoes/:id_militar
 * Encerra/revoga a liberação individual do militar no mês.
 */
requerimentoDigitalController.revogarLiberacaoIndividual = async (req, res) => {
  try {
    const mesReferencia = String(req.params.mes_referencia || '').trim();
    const idMilitar = Number(req.params.id_militar);
    const { rows } = await db.query(
      `UPDATE LIBERACAO_INDIVIDUAL_REQUERIMENTO
       SET status = 'ENCERRADA', atualizado_em = NOW()
       WHERE mes_referencia = $1 AND id_militar = $2
       RETURNING *`,
      [mesReferencia, idMilitar]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Liberação individual não encontrada.' } });
    }
    res.json({ success: true, data: rows[0] });
  } catch (e) {
    console.error('[LIBERACAO_INDIVIDUAL] Erro ao revogar:', e);
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/requerimentos/assinaturas/:id_militar/:mes_referencia/pdf-dados
 * Retorna os dados da assinatura vigente de um militar para geração do PDF individual no Admin.
 */
requerimentoDigitalController.obterDadosPdfMilitar = async (req, res) => {
  try {
    const idMilitar = Number(req.params.id_militar);
    const mesReferencia = String(req.params.mes_referencia || '').trim();

    const assinatura = await db.get(
      `SELECT id_assinatura, id_requerimento, versao, numero_requerimento, mes_referencia,
              codigo_identificador, codigo_verificador, codigo_crc, hash_sha256,
              assinado_em, snapshot_documento, tipo_requerimento
       FROM ASSINATURAS_REQUERIMENTO
       WHERE id_militar = $1 AND mes_referencia = $2 AND vigente = TRUE
         AND COALESCE(tipo_requerimento, 'INCLUSAO') = 'INCLUSAO'
       ORDER BY versao DESC LIMIT 1`,
      [idMilitar, mesReferencia]
    );

    if (!assinatura) {
      return res.status(404).json({
        success: false,
        error: { code: 'SIGNATURE_NOT_FOUND', message: 'Nenhuma assinatura digital vigente encontrada para este militar no mês.' }
      });
    }

    res.json({ success: true, data: assinatura });
  } catch (e) {
    console.error('[PDF_INDIVIDUAL] Erro ao buscar dados:', e);
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

/**
 * GET /api/requerimentos/assinaturas/:mes_referencia/pdfs-lote
 * Retorna todas as assinaturas vigentes do mês de referência para download em lote.
 */
requerimentoDigitalController.obterDadosPdfsLote = async (req, res) => {
  try {
    const mesReferencia = String(req.params.mes_referencia || '').trim();
    const { rows } = await db.query(
      `SELECT DISTINCT ON (ar.id_militar)
              ar.id_assinatura, ar.id_militar, ar.id_requerimento, ar.versao,
              ar.numero_requerimento, ar.mes_referencia,
              ar.codigo_identificador, ar.codigo_verificador, ar.codigo_crc, ar.hash_sha256,
              ar.assinado_em, ar.snapshot_documento,
              e.posto_graduacao, e.nome_guerra, e.matricula
       FROM ASSINATURAS_REQUERIMENTO ar
       JOIN EFETIVO e ON e.id_militar = ar.id_militar
       WHERE ar.mes_referencia = $1 AND ar.vigente = TRUE
         AND COALESCE(ar.tipo_requerimento, 'INCLUSAO') = 'INCLUSAO'
       ORDER BY ar.id_militar, ar.versao DESC`,
      [mesReferencia]
    );
    res.json({ success: true, data: rows });
  } catch (e) {
    console.error('[PDF_LOTE] Erro ao buscar lote:', e);
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: e.message } });
  }
};

module.exports = requerimentoDigitalController;
