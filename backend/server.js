'use strict';

process.env.FORCE_COLOR = '0';
process.env.NO_COLOR = '1';
process.env.TERM = 'dumb';

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// Middlewares de Segurança
let helmet;
try {
  helmet = require('helmet');
} catch {
  console.warn('[WARN] helmet não disponível, pulando headers de segurança.');
}

const { setupDB } = require('./db');
const { loadHolidays } = require('./utils/helpers');
const { AVATARS_DIR } = require('./middleware/upload');
const { controlarAcessoSwagger } = require('./middleware/swaggerAuth');
const openApiSpec = require('./docs/openapi');
const apiRoutes = require('./routes');

let swaggerUi = null;
try {
  swaggerUi = require('swagger-ui-express');
} catch {
  console.warn('[WARN] swagger-ui-express não disponível, rota /api/docs desativada.');
}

const app = express();
app.set('trust proxy', 1);

const PORT = process.env.PORT || 3001;

// Middlewares Globais
const defaultAllowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://192.168.1.18:5173',
  'https://gsvr.192.168.1.18.nip.io',
  'https://gsvr.45.234.245.204.nip.io:36419',
  'http://gsvr.45.234.245.204.nip.io:36419'
];
const envOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const allowedOrigins = new Set([...defaultAllowedOrigins, ...envOrigins]);

app.use(cors({
  origin: (origin, callback) => {
    // Permite requisições sem Origin (curl, mobile apps, healthcheck, server-to-server)
    if (!origin || allowedOrigins.has(origin) || /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.1\.\d+|gsvr\.[\d.]+\.nip\.io)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origem não autorizada pelo CORS: ${origin}`));
  },
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logger de requisições simples
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Servir avatares estáticos
app.use('/avatars', express.static(AVATARS_DIR));

// Proteção de Cabeçalhos HTTP com Helmet
if (helmet) {
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  }));
  console.log('[Security] Helmet ativado — headers HTTP protegidos.');
}

// ============================================================
// DOCUMENTAÇÃO INTERATIVA SWAGGER / OPENAPI 3.0
// ============================================================
app.get('/api/docs.json', controlarAcessoSwagger, (req, res) => {
  res.json(openApiSpec);
});

if (swaggerUi) {
  app.use(
    '/api/docs',
    controlarAcessoSwagger,
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec, {
      customSiteTitle: 'GSVR API — Swagger Docs',
      swaggerOptions: {
        persistAuthorization: true,
        docExpansion: 'none',
        filter: true
      }
    })
  );
  console.log('[Docs] Swagger UI montado em /api/docs (JSON em /api/docs.json).');
}

// ============================================================
// ROTAS DA APLICAÇÃO (MODULARIZADAS)
// ============================================================
app.use('/api', apiRoutes);

// Tratamento de Rota 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Rota ${req.method} ${req.originalUrl} não encontrada.`
    }
  });
});

// Tratamento Global de Erros
app.use((err, req, res, next) => {
  console.error('[UNHANDLED ERROR]', err);
  res.status(err.status || 500).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.message || 'Erro interno no servidor.'
    }
  });
});

// ============================================================
// INICIALIZAÇÃO DO SERVIDOR
// ============================================================
let server = null;

async function startServer() {
  try {
    await setupDB();
    await loadHolidays();
    server = app.listen(PORT, () => {
      console.log(`[SERVER] GSVR Backend modularizado rodando em http://localhost:${PORT}`);
    });
    return server;
  } catch (err) {
    console.error('[FATAL] Falha na inicialização do servidor:', err);
    process.exit(1);
  }
}

// Inicia se executado diretamente
if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
