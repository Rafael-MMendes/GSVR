'use strict';

const authRbacUsersPaths = {
  '/health': {
    get: {
      tags: ['Sistema'],
      summary: 'Healthcheck da API e conexão com PostgreSQL',
      security: [],
      responses: {
        200: { description: 'Serviço operacional', content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } } } },
        503: { description: 'Banco indisponível' }
      }
    }
  },
  '/login': {
    post: {
      tags: ['Autenticação'],
      summary: 'Autenticar usuário (CPF/Matrícula + Senha)',
      security: [],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } } },
      responses: {
        200: { description: 'Autenticação bem-sucedida', content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginResponse' } } } },
        401: { description: 'Credenciais inválidas' }
      }
    }
  },
  '/me': {
    get: {
      tags: ['Autenticação'],
      summary: 'Obter dados do usuário autenticado, perfis e permissões',
      responses: { 200: { description: 'Perfil retornado' }, 401: { description: 'Não autenticado' } }
    }
  },
  '/change-password': {
    post: {
      tags: ['Autenticação'],
      summary: 'Alterar senha do próprio usuário autenticado',
      responses: { 200: { description: 'Senha alterada' }, 400: { description: 'Validação falhou' } }
    }
  },
  '/usuarios': {
    get: { tags: ['Usuários'], summary: 'Listar usuários cadastrados', responses: { 200: { description: 'Lista de usuários' } } },
    post: { tags: ['Usuários'], summary: 'Criar novo usuário', responses: { 201: { description: 'Usuário criado' } } }
  },
  '/usuarios/{id}/status': {
    put: {
      tags: ['Usuários'],
      summary: 'Ativar ou desativar usuário',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: { description: 'Status atualizado' } }
    }
  },
  '/usuarios/{id}/admin': {
    put: {
      tags: ['Usuários'],
      summary: 'Promover ou rebaixar privilégio de administrador',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
      responses: { 200: { description: 'Privilégio atualizado' } }
    }
  },
  '/rbac/roles': {
    get: { tags: ['RBAC'], summary: 'Listar papéis (roles) e permissões', responses: { 200: { description: 'Lista de papéis' } } },
    post: { tags: ['RBAC'], summary: 'Criar papel RBAC', responses: { 201: { description: 'Papel criado' } } }
  },
  '/rbac/permissions': {
    get: { tags: ['RBAC'], summary: 'Listar catálogo de permissões do sistema', responses: { 200: { description: 'Lista de permissões' } } }
  },
  '/admin/audit-logs': {
    get: { tags: ['Administração'], summary: 'Consultar trilha de auditoria (audit_logs)', responses: { 200: { description: 'Logs retornados' } } }
  }
};

module.exports = authRbacUsersPaths;
