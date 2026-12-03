'use strict';

const escalasServicosRelatoriosPaths = {
  '/schedules': {
    get: {
      tags: ['Escalas'],
      summary: 'Listar escalas planejadas por ciclo ou data',
      responses: { 200: { description: 'Lista de escalas', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/EscalaPlanejada' } } } } } }
    },
    post: {
      tags: ['Escalas'],
      summary: 'Alocar militar em escala planejada',
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/EscalaPlanejada' } } } },
      responses: { 201: { description: 'Escala criada' } }
    }
  },
  '/schedules/suggest': {
    post: {
      tags: ['Escalas'],
      summary: 'Gerar sugestão automática de escala (equidade e disponibilidade)',
      responses: { 200: { description: 'Sugestão de guarnição gerada' } }
    }
  },
  '/my-schedules': {
    get: { tags: ['Minhas Escalas'], summary: 'Consultar escalas futuras e executadas do militar logado', responses: { 200: { description: 'Escalas retornadas' } } }
  },
  '/my-schedules/{id}/ciente': {
    post: {
      tags: ['Minhas Escalas'],
      summary: 'Registrar ciência de escala pelo militar',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: { description: 'Ciência registrada' } }
    }
  },
  '/my-schedules/{id}/permuta': {
    post: {
      tags: ['Minhas Escalas'],
      summary: 'Solicitar permuta de serviço',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 201: { description: 'Permuta solicitada' } }
    }
  },
  '/servicos-executados': {
    get: { tags: ['Serviços Executados'], summary: 'Listar serviços executados', responses: { 200: { description: 'Lista de serviços executados' } } }
  },
  '/servicos/conferencia-digital': {
    post: { tags: ['Serviços Executados'], summary: 'Registrar conferência digital de presença', responses: { 200: { description: 'Conferência salva' } } }
  },
  '/financeiro/resumo': {
    get: { tags: ['Financeiro'], summary: 'Obter resumo financeiro e gastos de Força Tarefa', responses: { 200: { description: 'Resumo financeiro' } } }
  },
  '/reports/operacional-detalhado': {
    get: { tags: ['Relatórios'], summary: 'Relatório operacional detalhado (planejado, executado e desistências)', responses: { 200: { description: 'Relatório retornado' } } }
  },
  '/reports/disponibilidade-grid': {
    get: {
      tags: ['Relatórios'],
      summary: 'Grade consolidada de disponibilidade de um militar no ciclo',
      parameters: [
        { name: 'id_militar', in: 'query', required: true, schema: { type: 'integer' } },
        { name: 'ciclo_id', in: 'query', required: true, schema: { type: 'integer' } }
      ],
      responses: { 200: { description: 'Grade retornada' } }
    }
  },
  '/reports/equidade-orcamento': {
    get: { tags: ['Relatórios'], summary: 'Indicadores de equidade de alocação e orçamento', responses: { 200: { description: 'Indicadores retornados' } } }
  }
};

module.exports = escalasServicosRelatoriosPaths;
