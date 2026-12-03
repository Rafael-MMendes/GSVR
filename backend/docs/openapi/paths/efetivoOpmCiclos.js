'use strict';

const efetivoOpmCiclosPaths = {
  '/efetivo': {
    get: {
      tags: ['Efetivo'],
      summary: 'Listar militares do efetivo',
      responses: { 200: { description: 'Lista de militares', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Militar' } } } } } }
    },
    post: {
      tags: ['Efetivo'],
      summary: 'Cadastrar novo militar no efetivo',
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Militar' } } } },
      responses: { 201: { description: 'Militar cadastrado' } }
    }
  },
  '/efetivo/{id}': {
    put: {
      tags: ['Efetivo'],
      summary: 'Atualizar dados de um militar',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: { description: 'Militar atualizado' } }
    },
    delete: {
      tags: ['Efetivo'],
      summary: 'Remover/inativar militar',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: { description: 'Militar removido' } }
    }
  },
  '/opms': {
    get: { tags: ['OPMs'], summary: 'Listar OPMs cadastradas', responses: { 200: { description: 'Lista de OPMs' } } },
    post: { tags: ['OPMs'], summary: 'Cadastrar nova OPM', responses: { 201: { description: 'OPM criada' } } }
  },
  '/ciclos': {
    get: {
      tags: ['Ciclos'],
      summary: 'Listar ciclos operacionais',
      responses: { 200: { description: 'Lista de ciclos', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Ciclo' } } } } } }
    },
    post: {
      tags: ['Ciclos'],
      summary: 'Criar novo ciclo operacional',
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Ciclo' } } } },
      responses: { 201: { description: 'Ciclo criado' } }
    }
  },
  '/ciclos/{id}': {
    put: {
      tags: ['Ciclos'],
      summary: 'Atualizar ciclo operacional',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: { description: 'Ciclo atualizado' } }
    },
    delete: {
      tags: ['Ciclos'],
      summary: 'Excluir ciclo operacional',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: { description: 'Ciclo excluído' } }
    }
  }
};

module.exports = efetivoOpmCiclosPaths;
