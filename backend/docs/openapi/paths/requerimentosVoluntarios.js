'use strict';

const requerimentosVoluntariosPaths = {
  '/requerimentos/configuracao-institucional': {
    get: { tags: ['Requerimento Digital'], summary: 'Obter dados do Comandante do Batalhão e OPM', responses: { 200: { description: 'Configuração retornada' } } },
    put: { tags: ['Requerimento Digital'], summary: 'Atualizar dados do Comandante do Batalhão', responses: { 200: { description: 'Configuração salva' } } }
  },
  '/requerimentos/janelas': {
    get: { tags: ['Requerimento Digital'], summary: 'Listar janelas de liberação por Mês de Referência', responses: { 200: { description: 'Lista de janelas' } } }
  },
  '/requerimentos/janelas/{mes_referencia}': {
    put: {
      tags: ['Requerimento Digital'],
      summary: 'Liberar, reabrir ou encerrar janela de requerimento do mês (YYYY-MM)',
      parameters: [{ name: 'mes_referencia', in: 'path', required: true, schema: { type: 'string', example: '2026-12' } }],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/JanelaRequerimentoRequest' } } } },
      responses: {
        200: { description: 'Janela salva' },
        400: { description: 'Ciclos do mês não cadastrados (CYCLES_MISSING) ou datas inválidas', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErroPadrao' } } } }
      }
    }
  },
  '/requerimentos/{id}/documento-assinado': {
    get: {
      tags: ['Requerimento Digital'],
      summary: 'Obter snapshot e assinatura eletrônica vigente de um requerimento (Admin)',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: { description: 'Documento assinado retornado' }, 404: { description: 'Sem assinatura digital' } }
    }
  },
  '/meu-requerimento/status': {
    get: {
      tags: ['Requerimento Digital'],
      summary: 'Obter janelas, grade mensal (X, S e D), dias escalados e assinaturas do militar autenticado',
      responses: { 200: { description: 'Status mensal retornado' } }
    }
  },
  '/meu-requerimento/{mes_referencia}/assinar': {
    post: {
      tags: ['Requerimento Digital'],
      summary: 'Assinar eletronicamente Requerimento de Inclusão no SVR (mês inteiro)',
      parameters: [{ name: 'mes_referencia', in: 'path', required: true, schema: { type: 'string', example: '2026-12' } }],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RequerimentoInclusaoRequest' } } } },
      responses: {
        200: { description: 'Requerimento assinado e fragmentado nos 2 ciclos' },
        401: { description: 'Senha inválida' },
        403: { description: 'Janela encerrada' }
      }
    }
  },
  '/meu-requerimento/{mes_referencia}/exclusao/assinar': {
    post: {
      tags: ['Requerimento Digital'],
      summary: 'Assinar eletronicamente Requerimento de Exclusão / Desistência (D)',
      description: 'Disponível a qualquer momento para datas futuras nas quais o militar estava voluntário (X) e não foi escalado. Exige motivo_desistencia >= 10 caracteres.',
      parameters: [{ name: 'mes_referencia', in: 'path', required: true, schema: { type: 'string', example: '2026-12' } }],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RequerimentoExclusaoRequest' } } } },
      responses: {
        200: { description: 'Exclusão registrada (D) e assinada eletronicamente' },
        400: { description: 'Motivo curto, data passada ou sem turnos ativos' },
        401: { description: 'Senha inválida' },
        409: { description: 'Bloqueado: militar já escalado na data (DAY_ALREADY_SCHEDULED)' }
      }
    }
  },
  '/public/verificar-requerimento': {
    get: {
      tags: ['Requerimento Digital'],
      summary: 'Verificação pública de autenticidade de Requerimento Digital (QR Code / Hash SHA-256)',
      security: [],
      parameters: [
        { name: 'identificador', in: 'query', schema: { type: 'string' } },
        { name: 'verificador', in: 'query', schema: { type: 'string' } },
        { name: 'crc', in: 'query', schema: { type: 'string' } },
        { name: 'hash', in: 'query', schema: { type: 'string' } }
      ],
      responses: { 200: { description: 'Resultado da validação de integridade' }, 404: { description: 'Documento não localizado' } }
    }
  },
  '/voluntarios': {
    get: { tags: ['Voluntários'], summary: 'Listar voluntários e disponibilidades por ciclo', responses: { 200: { description: 'Lista de voluntários' } } }
  },
  '/import/requerimentos': {
    post: { tags: ['Importação'], summary: 'Importar requerimentos em PDF (com detecção de conflito por CPF)', responses: { 200: { description: 'Importação processada' } } }
  }
};

module.exports = requerimentosVoluntariosPaths;
