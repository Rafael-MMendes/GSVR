'use strict';

/**
 * Serviço de autenticação delegada ao sistema ACL (acl-dashboard / NextAuth v5 ou REST).
 * Fonte de verdade única para login e senha, com timeout curto e sem log de senhas.
 */

function isAclHabilitado() {
  if (String(process.env.ACL_ENABLED || '').toLowerCase() === 'false') return false;
  return Boolean(process.env.ACL_API_URL || String(process.env.ACL_ENABLED || '').toLowerCase() === 'true');
}

function obterConfigAcl() {
  return {
    baseUrl: String(process.env.ACL_API_URL || 'http://dashboard:3000').replace(/\/+$/, ''),
    modo: String(process.env.ACL_AUTH_MODE || 'nextauth').toLowerCase(),
    loginPath: String(process.env.ACL_LOGIN_PATH || '/api/auth/login'),
    timeoutMs: Number(process.env.ACL_TIMEOUT_MS || 5000)
  };
}

function extrairCookies(headers) {
  if (!headers) return '';
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  }
  const raw = headers.get ? headers.get('set-cookie') : null;
  if (!raw) return '';
  return raw.split(',').map((c) => c.split(';')[0].trim()).join('; ');
}

function temCookieSessaoNextAuth(headers) {
  if (!headers) return false;
  const lista = typeof headers.getSetCookie === 'function'
    ? headers.getSetCookie()
    : [headers.get ? headers.get('set-cookie') : ''].filter(Boolean);
  return lista.some((c) => /(?:__Secure-)?authjs\.session-token=[^;]+/.test(c) && !/Max-Age=0/i.test(c));
}

/**
 * Valida CPF/identificador e senha contra o sistema ACL.
 * @param {string} identificador - CPF (11 dígitos) ou e-mail
 * @param {string} senha - Senha em texto plano (nunca logada)
 * @param {typeof fetch} [fetchImpl] - Injeção opcional para testes unitários
 * @returns {Promise<{ autenticado: boolean, indisponivel: boolean, erro?: string, usuarioAcl?: { cpf: string } }>}
 */
async function autenticarNoAcl(identificador, senha, fetchImpl = global.fetch) {
  const { baseUrl, modo, loginPath, timeoutMs } = obterConfigAcl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (modo === 'rest') {
      const resp = await fetchImpl(`${baseUrl}${loginPath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ cpf: identificador, password: senha }),
        signal: controller.signal
      });
      if (resp.status >= 500) {
        return { autenticado: false, indisponivel: true, erro: `ACL_HTTP_${resp.status}` };
      }
      if (!resp.ok) {
        return { autenticado: false, indisponivel: false, erro: 'INVALID_CREDENTIALS' };
      }
      const data = await resp.json().catch(() => ({}));
      return { autenticado: true, indisponivel: false, usuarioAcl: data.user || { cpf: identificador } };
    }

    // Modo padrão: NextAuth v5 (acl-dashboard)
    const csrfResp = await fetchImpl(`${baseUrl}/api/auth/csrf`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (csrfResp.status >= 500) {
      return { autenticado: false, indisponivel: true, erro: `ACL_CSRF_${csrfResp.status}` };
    }
    const csrfData = await csrfResp.json().catch(() => ({}));
    const csrfToken = csrfData?.csrfToken;
    if (!csrfToken) {
      return { autenticado: false, indisponivel: true, erro: 'ACL_CSRF_MISSING' };
    }
    const csrfCookies = extrairCookies(csrfResp.headers);

    const formBody = new URLSearchParams({
      csrfToken,
      cpf: String(identificador),
      password: String(senha),
      redirect: 'false',
      json: 'true'
    });

    const loginResp = await fetchImpl(`${baseUrl}/api/auth/callback/credentials`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        ...(csrfCookies ? { Cookie: csrfCookies } : {})
      },
      body: formBody.toString(),
      redirect: 'manual',
      signal: controller.signal
    });

    if (loginResp.status >= 500) {
      return { autenticado: false, indisponivel: true, erro: `ACL_LOGIN_${loginResp.status}` };
    }

    const location = loginResp.headers?.get ? (loginResp.headers.get('location') || '') : '';
    const possuiSessao = temCookieSessaoNextAuth(loginResp.headers);
    if (possuiSessao && !location.includes('error=')) {
      return { autenticado: true, indisponivel: false, usuarioAcl: { cpf: String(identificador) } };
    }

    // Caso o NextAuth responda 200 JSON com { url } sem error=
    if (loginResp.ok && !location.includes('error=')) {
      const body = await loginResp.json().catch(() => ({}));
      const urlResp = String(body?.url || '');
      if (possuiSessao || (urlResp && !urlResp.includes('error='))) {
        return { autenticado: true, indisponivel: false, usuarioAcl: { cpf: String(identificador) } };
      }
    }

    return { autenticado: false, indisponivel: false, erro: 'INVALID_CREDENTIALS' };
  } catch (err) {
    return {
      autenticado: false,
      indisponivel: true,
      erro: err?.name === 'AbortError' ? 'ACL_TIMEOUT' : (err?.code || 'ACL_NETWORK_ERROR')
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  isAclHabilitado,
  obterConfigAcl,
  autenticarNoAcl
};
