'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { autenticarNoAcl, isAclHabilitado } = require('../services/AclAuthServico');

test('AclAuthServico — integração NextAuth v5 / REST e tratamento de falhas', async (t) => {
  const originalUrl = process.env.ACL_API_URL;
  const originalMode = process.env.ACL_AUTH_MODE;
  const originalEnabled = process.env.ACL_ENABLED;

  t.afterEach(() => {
    if (originalUrl === undefined) delete process.env.ACL_API_URL; else process.env.ACL_API_URL = originalUrl;
    if (originalMode === undefined) delete process.env.ACL_AUTH_MODE; else process.env.ACL_AUTH_MODE = originalMode;
    if (originalEnabled === undefined) delete process.env.ACL_ENABLED; else process.env.ACL_ENABLED = originalEnabled;
  });

  await t.test('isAclHabilitado respeita ACL_ENABLED e ACL_API_URL', () => {
    delete process.env.ACL_API_URL;
    delete process.env.ACL_ENABLED;
    assert.equal(isAclHabilitado(), false);

    process.env.ACL_API_URL = 'http://dashboard:3000';
    assert.equal(isAclHabilitado(), true);

    process.env.ACL_ENABLED = 'false';
    assert.equal(isAclHabilitado(), false);
  });

  await t.test('autentica com sucesso no modo NextAuth quando cookie de sessão é emitido', async () => {
    process.env.ACL_API_URL = 'http://dashboard:3000';
    process.env.ACL_AUTH_MODE = 'nextauth';

    let step = 0;
    const mockFetch = async () => {
      step += 1;
      if (step === 1) {
        return {
          status: 200,
          ok: true,
          headers: { getSetCookie: () => ['authjs.csrf-token=abc123; Path=/'] },
          json: async () => ({ csrfToken: 'csrf-xyz' })
        };
      }
      return {
        status: 200,
        ok: true,
        headers: {
          get: () => '',
          getSetCookie: () => ['authjs.session-token=sessao-valida-jwt; Path=/; HttpOnly']
        },
        json: async () => ({ url: 'http://dashboard:3000/' })
      };
    };

    const res = await autenticarNoAcl('03907636406', 'SenhaCorreta', mockFetch);
    assert.equal(res.autenticado, true);
    assert.equal(res.indisponivel, false);
  });

  await t.test('retorna autenticado=false quando NextAuth rejeita credenciais', async () => {
    process.env.ACL_API_URL = 'http://dashboard:3000';
    process.env.ACL_AUTH_MODE = 'nextauth';

    let step = 0;
    const mockFetch = async () => {
      step += 1;
      if (step === 1) {
        return {
          status: 200,
          ok: true,
          headers: { getSetCookie: () => ['authjs.csrf-token=abc123; Path=/'] },
          json: async () => ({ csrfToken: 'csrf-xyz' })
        };
      }
      return {
        status: 302,
        ok: false,
        headers: {
          get: (k) => (k === 'location' ? '/login?error=CredentialsSignin' : ''),
          getSetCookie: () => []
        }
      };
    };

    const res = await autenticarNoAcl('03907636406', 'SenhaErrada', mockFetch);
    assert.equal(res.autenticado, false);
    assert.equal(res.indisponivel, false);
  });

  await t.test('retorna indisponivel=true em erro de rede', async () => {
    process.env.ACL_API_URL = 'http://dashboard:3000';
    const mockFetch = async () => {
      const err = new Error('connect ECONNREFUSED');
      err.code = 'ECONNREFUSED';
      throw err;
    };

    const res = await autenticarNoAcl('03907636406', 'Qualquer', mockFetch);
    assert.equal(res.autenticado, false);
    assert.equal(res.indisponivel, true);
  });
});
