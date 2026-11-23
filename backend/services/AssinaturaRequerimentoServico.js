'use strict';

const crypto = require('crypto');

let bcrypt = null;
try {
  bcrypt = require('bcrypt');
} catch {
  try {
    bcrypt = require('bcryptjs');
  } catch {
    bcrypt = null;
  }
}

const TEXTO_DECLARACAO_LEGAL =
  'Em atendimento ao que prescreve os incisos II, III, IV e VI, do Art. 5º da Lei Estadual nº 7.581, de 07 de fevereiro de 2014, ' +
  'declaro estar apto para o serviço operacional, não estar agregado, em gozo de qualquer tipo de licença ou férias, nem cumprindo ' +
  'punição disciplinar e trabalhei efetivamente 30 (trinta) horas semanais, no mínimo, tendo total assiduidade nas minhas atividades ' +
  'administrativas e operacionais nos 30 (trinta) dias anteriores à data do serviço pretendido.';

const TEXTO_REFERENCIA_LEGAL =
  'Art. 5, inc I da Lei nº 7.581 de 7 de fevereiro de 2014 alterada pela Lei nº 7.952 de 12 de dezembro de 2017 e Art. 3º, §1º do Decreto Estadual nº 35.142 de 15 de agosto de 2014.';

/**
 * Serializa um objeto de forma determinística (chaves ordenadas) para cálculo de SHA-256.
 */
function serializarCanonico(valor) {
  if (valor === null || valor === undefined) return 'null';
  if (typeof valor !== 'object') return JSON.stringify(valor);
  if (Array.isArray(valor)) {
    return `[${valor.map(serializarCanonico).join(',')}]`;
  }
  const chaves = Object.keys(valor).sort();
  return `{${chaves.map((k) => `${JSON.stringify(k)}:${serializarCanonico(valor[k])}`).join(',')}}`;
}

/**
 * Calcula SHA-256 hexadecimal (64 caracteres) sobre o snapshot canônico do requerimento.
 */
function calcularHashSnapshot(snapshot) {
  const textoCanonico = serializarCanonico(snapshot);
  return crypto.createHash('sha256').update(textoCanonico, 'utf8').digest('hex');
}

/**
 * Deriva códigos curtos legíveis (Identificador, Verificador e CRC) a partir do hash e sequência.
 */
function gerarCodigosVerificacao(hashSha256, idRequerimento, versao = 1) {
  const numIdentificador = String(1000000 + (Number(idRequerimento || 0) * 10) + Number(versao || 1));
  const verificadorNumerico = String(parseInt(hashSha256.slice(0, 8), 16) % 90000 + 10000);
  const crcNumerico = String(parseInt(hashSha256.slice(8, 16), 16) % 90000000 + 10000000);
  return {
    codigo_identificador: numIdentificador,
    codigo_verificador: verificadorNumerico,
    codigo_crc: crcNumerico
  };
}

/**
 * Gera número único de requerimento (ex.: 00001/2026-9BPM) usando sequência do banco.
 */
async function gerarNumeroRequerimento(dbOrClient, anoReferencia) {
  const ano = anoReferencia || new Date().getFullYear();
  const res = await dbOrClient.query("SELECT nextval('seq_numero_requerimento') AS seq");
  const seq = Number(res.rows?.[0]?.seq || 1);
  return `${String(seq).padStart(5, '0')}/${ano}-9BPM`;
}

/**
 * Monta o snapshot imutável do documento oficial assinado pelo militar.
 */
function montarSnapshotDocumento({
  numero_requerimento,
  militar,
  ciclo,
  configuracao,
  concorre_motorista,
  grade,
  assinado_em
}) {
  const gradeNormalizada = (Array.isArray(grade) ? grade : [])
    .map((item) => ({
      dia_mes: String(item.dia_mes).slice(0, 10),
      horario_turno: String(item.horario_turno || '').trim(),
      tipo: item.tipo === 'S' ? 'S' : 'X'
    }))
    .sort((a, b) => (a.dia_mes + a.horario_turno).localeCompare(b.dia_mes + b.horario_turno));

  return {
    versao_esquema: 1,
    numero_requerimento,
    assinado_em,
    assunto: 'Inclusão em Escala de Serviço Voluntário Remunerado',
    referencia_legal: TEXTO_REFERENCIA_LEGAL,
    declaracao_legal: TEXTO_DECLARACAO_LEGAL,
    institucional: {
      comandante_nome: configuracao?.comandante_nome || 'PEDRO BARBOSA DE OLIVEIRA JÚNIOR',
      comandante_posto_quadro: configuracao?.comandante_posto_quadro || 'Ten Cel QOEM',
      comandante_cargo: configuracao?.comandante_cargo || 'Comandante do 9º BPM',
      opm_nome: configuracao?.opm_nome || '9º BATALHÃO DE POLÍCIA MILITAR',
      comando_regional: configuracao?.comando_regional || 'COMANDO DE POLICIAMENTO DA REGIÃO SERTÃO',
      cidade_quartel: configuracao?.cidade_quartel || 'Delmiro Gouveia'
    },
    ciclo: {
      id_ciclo: Number(ciclo.id_ciclo),
      nome_ciclo: ciclo.nome_ciclo,
      data_inicio: String(ciclo.data_inicio).slice(0, 10),
      data_fim: String(ciclo.data_fim).slice(0, 10)
    },
    militar: {
      id_militar: Number(militar.id_militar),
      nome_completo: militar.nome_completo || militar.nome_guerra || '',
      nome_guerra: militar.nome_guerra || '',
      posto_graduacao: militar.posto_graduacao || '',
      cpf: militar.cpf || '',
      matricula: militar.matricula || '',
      numero_ordem: militar.numero_ordem || militar.matricula || '',
      opm: militar.opm || '9º BPM'
    },
    concorre_motorista: Boolean(concorre_motorista),
    grade: gradeNormalizada
  };
}

/**
 * Valida a senha do usuário autenticado para confirmação da assinatura eletrônica.
 */
async function verificarSenhaUsuario(senhaInformada, usuarioDb) {
  if (!senhaInformada || !usuarioDb) return false;
  const hashArmazenado = usuarioDb.password_hash || usuarioDb.password;
  if (!hashArmazenado) return false;
  if (bcrypt && /^\$2[aby]\$/.test(hashArmazenado)) {
    return bcrypt.compare(String(senhaInformada), hashArmazenado);
  }
  return String(senhaInformada) === String(hashArmazenado);
}

/**
 * Calcula o status operacional da janela de liberação com base no relógio do servidor.
 */
function calcularStatusJanela(janela, agora = new Date()) {
  if (!janela || !janela.ativo) return 'ENCERRADA';
  const inicio = new Date(janela.abertura_em);
  const fim = new Date(janela.fechamento_em);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) return 'ENCERRADA';
  if (agora < inicio) return 'AGENDADA';
  if (agora > fim) return 'ENCERRADA';
  return 'ABERTA';
}

module.exports = {
  TEXTO_DECLARACAO_LEGAL,
  TEXTO_REFERENCIA_LEGAL,
  serializarCanonico,
  calcularHashSnapshot,
  gerarCodigosVerificacao,
  gerarNumeroRequerimento,
  montarSnapshotDocumento,
  verificarSenhaUsuario,
  calcularStatusJanela
};
