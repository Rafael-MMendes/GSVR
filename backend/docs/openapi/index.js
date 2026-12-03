'use strict';

const schemas = require('./schemas');
const authRbacUsersPaths = require('./paths/authRbacUsers');
const efetivoOpmCiclosPaths = require('./paths/efetivoOpmCiclos');
const requerimentosVoluntariosPaths = require('./paths/requerimentosVoluntarios');
const escalasServicosRelatoriosPaths = require('./paths/escalasServicosRelatorios');

/**
 * Especificação OpenAPI 3.0.3 modular do GSVR (9º BPM / PMAL).
 */
const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'GSVR API — Gestão de Serviço Voluntário Remunerado',
    version: '1.0.0',
    description:
      'Documentação interativa (OpenAPI 3.0.3) da API REST do GSVR (9º BPM / PMAL). ' +
      'Para testar endpoints protegidos, clique em **Authorize** e informe o token JWT obtido em `POST /api/login`.'
  },
  servers: [
    { url: '/api', description: 'Servidor Atual (Relativo)' },
    { url: 'http://localhost:3001/api', description: 'Desenvolvimento Local' }
  ],
  tags: [
    { name: 'Sistema', description: 'Monitoramento e saúde da API' },
    { name: 'Autenticação', description: 'Login JWT, perfil e troca de senha' },
    { name: 'Usuários', description: 'Gestão de contas de acesso' },
    { name: 'RBAC', description: 'Papéis e permissões granulares' },
    { name: 'Administração', description: 'Auditoria e operações administrativas' },
    { name: 'Efetivo', description: 'Cadastro de policiais militares' },
    { name: 'OPMs', description: 'Organizações Policiais Militares' },
    { name: 'Ciclos', description: 'Ciclos operacionais do SVR' },
    { name: 'Requerimento Digital', description: 'Janelas mensais, Inclusão, Exclusão (Desistência D), assinatura eletrônica e verificação pública' },
    { name: 'Voluntários', description: 'Disponibilidades consolidadas' },
    { name: 'Importação', description: 'Importação de PDFs e planilhas' },
    { name: 'Escalas', description: 'Planejamento e sugestão automática de guarnições' },
    { name: 'Minhas Escalas', description: 'Portal do militar (escalas, ciência e permutas)' },
    { name: 'Serviços Executados', description: 'Conferência operacional e execução' },
    { name: 'Financeiro', description: 'Controle de gastos e cotas' },
    { name: 'Relatórios', description: 'Relatórios operacionais, individuais e de equidade' }
  ],
  security: [{ BearerAuth: [] }],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Informe o token JWT retornado por POST /api/login'
      }
    },
    schemas
  },
  paths: {
    ...authRbacUsersPaths,
    ...efetivoOpmCiclosPaths,
    ...requerimentosVoluntariosPaths,
    ...escalasServicosRelatoriosPaths
  }
};

module.exports = openApiSpec;
