'use strict';

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'gsvr_secret_key_change_in_prod';
const PERFIS_AUTORIZADOS_DOCS = new Set(['SUPERUSER', 'ADMIN']);

/**
 * Middleware de controle de acesso ao Swagger UI (/api/docs) e contrato (/api/docs.json).
 * - Em desenvolvimento (NODE_ENV !== 'production'): liberado diretamente.
 * - Em produção: exige ENABLE_SWAGGER=true; quando habilitado, exige JWT válido de SUPERUSER ou ADMIN
 *   (via header Authorization: Bearer <token> ou query ?token=<token>).
 */
function controlarAcessoSwagger(req, res, next) {
  const emProducao = process.env.NODE_ENV === 'production';
  const habilitado = String(process.env.ENABLE_SWAGGER || '').toLowerCase() === 'true';

  if (emProducao && !habilitado) {
    return res.status(404).json({
      success: false,
      error: {
        code: 'DOCS_DISABLED',
        message: 'Documentação interativa desabilitada neste ambiente.'
      }
    });
  }

  if (!emProducao) {
    return next();
  }

  // Em produção com ENABLE_SWAGGER=true: exigir JWT de SUPERUSER ou ADMIN
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearerToken || String(req.query?.token || '').trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Autenticação obrigatória (Bearer JWT de SUPERUSER ou ADMIN) para acessar /api/docs em produção.'
      }
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const roles = Array.isArray(decoded.roles) ? decoded.roles : [];
    const roleUnica = decoded.role ? [decoded.role] : [];
    const isAdminFlag = decoded.is_admin === true;
    const todosPerfis = new Set([...roles, ...roleUnica].map((r) => String(r).toUpperCase()));

    const autorizado = isAdminFlag || [...todosPerfis].some((r) => PERFIS_AUTORIZADOS_DOCS.has(r));
    if (!autorizado) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Acesso à documentação da API restrito a SUPERUSER ou ADMIN.'
        }
      });
    }

    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message: 'Token JWT inválido ou expirado.'
      }
    });
  }
}

module.exports = {
  controlarAcessoSwagger
};
