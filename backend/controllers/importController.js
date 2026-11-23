'use strict';
const db = require('../db');
const { processFile } = require('../services/RequirementImporter');
let pdfParser;
try {
  pdfParser = require('pdf-parse');
} catch (e) {
  console.warn('pdf-parse nao disponivel');
}

const importController = {};

/**
 * POST /import/volunteers/files
 */
importController.importVolunteersFiles = async (req, res, next) => {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, error: 'Nenhum arquivo recebido.' });
      }
      if (!pdfParser) {
        return res.status(503).json({ success: false, error: 'Módulo pdf-parse não disponível no servidor.' });
      }

      // ── Valida e parseia os novos campos obrigatórios ──────────────────────
      let ciclosIds = [];
      try {
        const rawCiclos = req.body.ciclos_ids;
        ciclosIds = typeof rawCiclos === 'string' ? JSON.parse(rawCiclos) : (rawCiclos || []);
        ciclosIds = ciclosIds.map(Number).filter(n => !isNaN(n) && n > 0);
      } catch {
        return res.status(400).json({ success: false, error: 'ciclos_ids inválido. Envie um array JSON com 1 ou 2 IDs de ciclo.' });
      }

      if (ciclosIds.length < 1 || ciclosIds.length > 2) {
        return res.status(400).json({ success: false, error: 'Selecione ao menos 1 e no máximo 2 ciclos para a importação.' });
      }

      const competencia = (req.body.competencia || '').trim();
      if (!competencia || !/^(0[1-9]|1[0-2])\/20\d{2}$/.test(competencia)) {
        return res.status(400).json({ success: false, error: 'Competência inválida. Use o formato MM/YYYY (ex: 06/2026).' });
      }

      // Valida existência dos ciclos no banco antes de processar os arquivos
      for (const idCiclo of ciclosIds) {
        const ciclo = await db.get('SELECT id_ciclo FROM CICLOS WHERE id_ciclo = $1', [idCiclo]);
        if (!ciclo) {
          return res.status(400).json({ success: false, error: `Ciclo ID ${idCiclo} não encontrado no banco de dados.` });
        }
      }

      const results = [];
      const errors  = [];
      const skipped = [];

      // Parseia decisões de conflito por CPF (se já enviadas pelo operador)
      let decisoesConflito = {};
      if (req.body.decisoes_conflito) {
        try {
          decisoesConflito = typeof req.body.decisoes_conflito === 'string'
            ? JSON.parse(req.body.decisoes_conflito)
            : req.body.decisoes_conflito;
        } catch {
          decisoesConflito = {};
        }
      }
      const verificarConflitos = String(req.body.verificar_conflitos || '').toLowerCase() === 'true';
      const [mesComp, anoComp] = competencia.split('/');
      const mesReferencia = `${anoComp}-${mesComp}`;
      const conflitos = [];

      // Pré-validação de conflitos por CPF no mês de referência (quando solicitado)
      if (verificarConflitos) {
        for (const file of req.files) {
          try {
            const preview = await processFile({
              buffer: file.buffer, originalname: file.originalname, mimetype: file.mimetype,
              size: file.size, db, pdfParser, idUsuario: req.user?.id || null, dryRun: true,
              ciclosIds, competencia
            });
            const cpfLimpo = String(preview?.extracted?.cpf || preview?.cpf || '').replace(/\D/g, '');
            if (!cpfLimpo) continue;
            if (decisoesConflito[cpfLimpo]) continue;

            const existente = await db.get(
              `SELECT r.id_requerimento, r.numero_requerimento, COALESCE(r.origem_cadastro, 'PDF') AS origem_cadastro,
                      e.nome_guerra, e.nome_completo, e.posto_graduacao, e.cpf
               FROM REQUERIMENTOS r
               JOIN EFETIVO e ON e.id_militar = r.id_militar
               WHERE REGEXP_REPLACE(COALESCE(e.cpf, ''), '[^0-9]', '', 'g') = $1
                 AND (r.mes_referencia = $2 OR r.id_ciclo = ANY($3::int[]))
               LIMIT 1`,
              [cpfLimpo, mesReferencia, ciclosIds]
            );
            if (existente) {
              conflitos.push({
                arquivo: file.originalname,
                cpf: cpfLimpo,
                militar: `${existente.posto_graduacao || ''} ${existente.nome_guerra || existente.nome_completo || ''}`.trim(),
                origem_atual: existente.origem_cadastro,
                numero_atual: existente.numero_requerimento || null,
                mes_referencia: mesReferencia
              });
            }
          } catch {
            // Erros de leitura serão reportados no processamento principal
          }
        }

        if (conflitos.length > 0) {
          return res.json({
            success: true,
            conflitos_detectados: true,
            mes_referencia: mesReferencia,
            conflitos
          });
        }
      }

      for (const file of req.files) {
        try {
          // Se operador optou por MANTER o requerimento atual para este CPF, pula o arquivo
          if (Object.keys(decisoesConflito).length > 0) {
            const preview = await processFile({
              buffer: file.buffer, originalname: file.originalname, mimetype: file.mimetype,
              size: file.size, db, pdfParser, idUsuario: req.user?.id || null, dryRun: true,
              ciclosIds, competencia
            });
            const cpfLimpo = String(preview?.extracted?.cpf || preview?.cpf || '').replace(/\D/g, '');
            if (cpfLimpo && decisoesConflito[cpfLimpo] === 'MANTER') {
              skipped.push({ file: file.originalname, cpf: cpfLimpo, motivo: 'Requerimento atual mantido por escolha do operador.' });
              continue;
            }
          }

          const result = await processFile({
            buffer:       file.buffer,
            originalname: file.originalname,
            mimetype:     file.mimetype,
            size:         file.size,
            db,
            pdfParser,
            idUsuario:    req.user?.id || null,
            dryRun:       false,
            ciclosIds,
            competencia,
          });

          if (result.success) {
            results.push(result);
          } else {
            errors.push({ file: file.originalname, ...result });
          }
        } catch (e) {
          console.error(`[IMPORT] Erro inesperado em ${file.originalname}:`, e.message);
          errors.push({ file: file.originalname, success: false, error: e.message });
        }
      }

      res.json({
        success:   true,
        processed: results.length,
        skipped:   skipped.length,
        skipped_items: skipped,
        competencia_usada: competencia,
        ciclos_usados: ciclosIds,
        results,
        errors:    errors.slice(0, 50),
      });
    };

/**
 * POST /import/preview
 */
importController.importPreview = async (req, res, next) => {
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'Nenhum arquivo recebido.' });
      }
      if (!pdfParser) {
        return res.status(503).json({ success: false, error: 'Módulo pdf-parse não disponível.' });
      }

      try {
        const result = await processFile({
          buffer:       req.file.buffer,
          originalname: req.file.originalname,
          mimetype:     req.file.mimetype,
          size:         req.file.size,
          db,
          pdfParser,
          idUsuario:    req.user?.id || null,
          dryRun:       true,
        });
        res.json(result);
      } catch (e) {
        res.status(500).json({ success: false, error: e.message });
      }
    };

/**
 * GET /import/logs
 */
importController.getImportLogs = async (req, res, next) => {
    try {
      const { id_militar, id_usuario, status, limit = 100 } = req.query;
      const conditions = [];
      const params     = [];

      if (id_militar) { params.push(id_militar); conditions.push(`il.id_militar = $${params.length}`); }
      if (id_usuario) { params.push(id_usuario); conditions.push(`il.id_usuario = $${params.length}`); }
      if (status)     { params.push(status);     conditions.push(`il.status = $${params.length}`); }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      params.push(Math.min(parseInt(limit, 10) || 100, 500));

      const rows = await db.all(
        `SELECT il.*, e.nome_guerra, e.posto_graduacao, u.numero_ordem as usuario_ordem
           FROM IMPORTACAO_LOG il
           LEFT JOIN EFETIVO e ON il.id_militar = e.id_militar
           LEFT JOIN users   u ON il.id_usuario = u.id
         ${where}
         ORDER BY il.importado_em DESC
         LIMIT $${params.length}`,
        params
      );
      res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
  };

module.exports = importController;
