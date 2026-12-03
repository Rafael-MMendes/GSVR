'use strict';

const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const requerimentoDigitalController = require('../controllers/requerimentoDigitalController');

// Rotas do Operador / Administrador do GSVR
router.get('/requerimentos/configuracao-institucional', authenticate, requerimentoDigitalController.obterConfiguracaoInstitucional);
router.put('/requerimentos/configuracao-institucional', authenticate, authorize('requerimento:gerenciar_janela'), requerimentoDigitalController.salvarConfiguracaoInstitucional);
router.get('/requerimentos/janelas', authenticate, authorize('requerimento:gerenciar_janela'), requerimentoDigitalController.listarJanelas);
router.put('/requerimentos/janelas/:mes_referencia', authenticate, authorize('requerimento:gerenciar_janela'), requerimentoDigitalController.salvarJanela);
router.get('/requerimentos/janelas/:mes_referencia/excecoes', authenticate, authorize('requerimento:gerenciar_janela'), requerimentoDigitalController.listarLiberacoesIndividuais);
router.put('/requerimentos/janelas/:mes_referencia/excecoes', authenticate, authorize('requerimento:gerenciar_janela'), requerimentoDigitalController.salvarLiberacaoIndividual);
router.delete('/requerimentos/janelas/:mes_referencia/excecoes/:id_militar', authenticate, authorize('requerimento:gerenciar_janela'), requerimentoDigitalController.revogarLiberacaoIndividual);
router.get('/requerimentos/assinaturas/:id_militar/:mes_referencia/pdf-dados', authenticate, authorize('escalas:read'), requerimentoDigitalController.obterDadosPdfMilitar);
router.get('/requerimentos/assinaturas/:mes_referencia/pdfs-lote', authenticate, authorize('escalas:read'), requerimentoDigitalController.obterDadosPdfsLote);
router.get('/requerimentos/:id/documento-assinado', authenticate, authorize('escalas:read'), requerimentoDigitalController.obterDocumentoAssinadoAdmin);

// Rotas do Militar (escopo estrito ao próprio usuário autenticado)
router.get('/meu-requerimento/status', authenticate, requerimentoDigitalController.obterMeuStatus);
router.post('/meu-requerimento/:mes_referencia/assinar', authenticate, requerimentoDigitalController.assinarMeuRequerimento);
router.post('/meu-requerimento/:mes_referencia/exclusao/assinar', authenticate, requerimentoDigitalController.assinarExclusaoRequerimento);

// Rota Pública de Verificação de Autenticidade (QR Code do PDF)
router.get('/public/verificar-requerimento', requerimentoDigitalController.verificarAutenticidadePublica);

module.exports = router;
