'use strict';

/**
 * Schemas reutilizáveis OpenAPI 3.0.3 do domínio GSVR.
 */
const schemas = {
  ErroPadrao: {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: false },
      error: {
        type: 'object',
        properties: {
          code: { type: 'string', example: 'VALIDATION_ERROR' },
          message: { type: 'string', example: 'Dados inválidos.' }
        }
      }
    }
  },
  HealthResponse: {
    type: 'object',
    properties: {
      status: { type: 'string', example: 'ok' },
      db: { type: 'string', example: 'connected' },
      uptime_seconds: { type: 'integer', example: 120 },
      timestamp: { type: 'string', format: 'date-time' }
    }
  },
  LoginRequest: {
    type: 'object',
    required: ['cpf', 'password'],
    properties: {
      cpf: { type: 'string', example: '03907636406', description: 'CPF (somente dígitos ou formatado) ou número de ordem' },
      password: { type: 'string', format: 'password', example: 'Senha@123' }
    }
  },
  LoginResponse: {
    type: 'object',
    properties: {
      token: { type: 'string', description: 'JWT Bearer Token' },
      user: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          cpf: { type: 'string' },
          nome: { type: 'string' },
          roles: { type: 'array', items: { type: 'string' } }
        }
      }
    }
  },
  Militar: {
    type: 'object',
    properties: {
      id_militar: { type: 'integer', example: 42 },
      posto_graduacao: { type: 'string', example: '2º Sgt QP' },
      nome_guerra: { type: 'string', example: 'ALAN KLEBER' },
      nome_completo: { type: 'string', example: 'ALAN KLEBER DE MENEZES SOARES' },
      cpf: { type: 'string', example: '00000000000' },
      matricula: { type: 'string', example: '1426060' },
      opm: { type: 'string', example: '9º BPM' },
      motorista: { type: 'string', enum: ['Sim', 'Não'], example: 'Sim' }
    }
  },
  Ciclo: {
    type: 'object',
    properties: {
      id_ciclo: { type: 'integer', example: 7 },
      data_inicio: { type: 'string', format: 'date', example: '2026-11-16' },
      data_fim: { type: 'string', format: 'date', example: '2026-12-15' },
      status: { type: 'string', example: 'ATIVO' }
    }
  },
  JanelaRequerimentoRequest: {
    type: 'object',
    required: ['abertura_em', 'fechamento_em', 'ativo'],
    properties: {
      abertura_em: { type: 'string', format: 'date-time', example: '2026-11-23T08:00:00Z' },
      fechamento_em: { type: 'string', format: 'date-time', example: '2026-11-25T18:00:00Z' },
      ativo: { type: 'boolean', example: true }
    }
  },
  ItemGradeRequerimento: {
    type: 'object',
    required: ['dia_mes', 'horario_turno'],
    properties: {
      dia_mes: { type: 'string', format: 'date', example: '2026-12-10' },
      horario_turno: {
        type: 'string',
        enum: ['07:00 ÀS 13:00', '13:00 ÀS 19:00', '19:00 ÀS 01:00', '01:00 ÀS 07:00'],
        example: '07:00 ÀS 13:00'
      },
      tipo: { type: 'string', enum: ['X', 'S', 'D'], example: 'X' }
    }
  },
  RequerimentoInclusaoRequest: {
    type: 'object',
    required: ['concorre_motorista', 'grade', 'senha', 'aceite_declaracao'],
    properties: {
      concorre_motorista: { type: 'boolean', example: true },
      grade: { type: 'array', items: { $ref: '#/components/schemas/ItemGradeRequerimento' } },
      senha: { type: 'string', format: 'password' },
      aceite_declaracao: { type: 'boolean', example: true }
    }
  },
  RequerimentoExclusaoRequest: {
    type: 'object',
    required: ['itens_exclusao', 'motivo_desistencia', 'senha', 'aceite_declaracao'],
    properties: {
      itens_exclusao: {
        type: 'array',
        items: {
          type: 'object',
          required: ['dia_mes', 'horario_turno'],
          properties: {
            dia_mes: { type: 'string', format: 'date', example: '2026-12-12' },
            horario_turno: { type: 'string', example: '07:00 ÀS 13:00' }
          }
        }
      },
      motivo_desistencia: { type: 'string', minLength: 10, example: 'Compromisso familiar inadiável na data.' },
      senha: { type: 'string', format: 'password' },
      aceite_declaracao: { type: 'boolean', example: true }
    }
  },
  EscalaPlanejada: {
    type: 'object',
    properties: {
      id_escala: { type: 'integer', example: 101 },
      id_ciclo: { type: 'integer', example: 7 },
      id_militar: { type: 'integer', example: 42 },
      data_servico: { type: 'string', format: 'date', example: '2026-12-05' },
      horario_servico: { type: 'string', example: '07:00 ÀS 13:00' },
      nome_recurso: { type: 'string', example: 'FT 01' },
      funcao: { type: 'string', example: 'Comandante' }
    }
  }
};

module.exports = schemas;
