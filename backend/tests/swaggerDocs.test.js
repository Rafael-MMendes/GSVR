'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const openApiSpec = require('../docs/openapi');
const { controlarAcessoSwagger } = require('../middleware/swaggerAuth');

const JWT_SECRET = process.env.JWT_SECRET || 'gsvr_secret_key_change_in_prod';

function criarRespostaMock() {
  return {
    statusCode: 200,
    body: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(p) {
      this.body = p;
      return this;
    }
  };
}

test('Swagger / OpenAPI 3.0.3 — contrato e controle de acesso', async (t) => {
  const originalEnv = process.env.NODE_ENV;
  const originalEnable = process.env.ENABLE_SWAGGER;

  t.afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    if (originalEnable === undefined) delete process.env.ENABLE_SWAGGER;
    else process.env.ENABLE_SWAGGER = originalEnable;
  });

  await t.test('especificação OpenAPI 3.0.3 possui metadados, BearerAuth e paths principais', () => {
    assert.equal(openApiSpec.openapi, '3.0.3');
    assert.ok(openApiSpec.info.title.includes('GSVR'));
    assert.equal(openApiSpec.components.securitySchemes.BearerAuth.scheme, 'bearer');
    assert.ok(openApiSpec.tags.length >= 15);
    assert.ok(openApiSpec.paths['/health']);
    assert.ok(openApiSpec.paths['/login']);
    assert.ok(openApiSpec.paths['/meu-requerimento/{mes_referencia}/assinar']);
    assert.ok(openApiSpec.paths['/meu-requerimento/{mes_referencia}/exclusao/assinar']);
    assert.ok(openApiSpec.paths['/public/verificar-requerimento']);
  });

  await t.test('libera acesso direto fora de produção', () => {
    process.env.NODE_ENV = 'development';
    let passou = false;
    controlarAcessoSwagger({ headers: {}, query: {} }, criarRespostaMock(), () => {
      passou = true;
    });
    assert.equal(passou, true);
  });

  await t.test('bloqueia em produção quando ENABLE_SWAGGER não está ativo (404)', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ENABLE_SWAGGER;
    const res = criarRespostaMock();
    controlarAcessoSwagger({ headers: {}, query: {} }, res, () => {});
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.error.code, 'DOCS_DISABLED');
  });

  await t.test('em produção com ENABLE_SWAGGER=true exige token (401) e perfil ADMIN/SUPERUSER (403 -> 200)', () => {
    process.env.NODE_ENV = 'production';
    process.env.ENABLE_SWAGGER = 'true';

    // Sem token -> 401
    const resSemToken = criarRespostaMock();
    controlarAcessoSwagger({ headers: {}, query: {} }, resSemToken, () => {});
    assert.equal(resSemToken.statusCode, 401);

    // Token de usuário comum -> 403
    const tokenComum = jwt.sign({ id: 2, roles: ['MILITAR'] }, JWT_SECRET);
    const resComum = criarRespostaMock();
    controlarAcessoSwagger({ headers: { authorization: `Bearer ${tokenComum}` }, query: {} }, resComum, () => {});
    assert.equal(resComum.statusCode, 403);

    // Token de ADMIN -> passa
    const tokenAdmin = jwt.sign({ id: 1, roles: ['ADMIN'] }, JWT_SECRET);
    let passou = false;
    controlarAcessoSwagger({ headers: { authorization: `Bearer ${tokenAdmin}` }, query: {} }, criarRespostaMock(), () => {
      passou = true;
    });
    assert.equal(passou, true);
  });
});
