import axios from 'axios';
import { API_URL } from '../utils/apiConfig';

/**
 * @typedef {import('../types/gsvr.types').EscalaPlanejada} EscalaPlanejada
 * @typedef {import('../types/gsvr.types').ServicoExecutado} ServicoExecutado
 */

export const scheduleApi = {
  /**
   * M13: Gera sugestão automática de escala baseada em disponibilidade, teto de 8 serviços e equidade.
   * @param {{ id_ciclo: number, data_servico: string, horario_servico?: string, nome_recurso?: string, qtd_patrulheiros?: number }} payload
   */
  suggest: (payload) => axios.post(`${API_URL}/schedules/suggest`, payload).then(r => r.data),
};

export const myScheduleApi = {
  /** @param {number} idEscala */
  confirmarCiente: (idEscala) => axios.post(`${API_URL}/my-schedules/${idEscala}/ciente`).then(r => r.data),

  /**
   * @param {number} idEscala
   * @param {{ id_militar_substituto?: number|null, motivo: string }} payload
   */
  solicitarPermuta: (idEscala, payload) => axios.post(`${API_URL}/my-schedules/${idEscala}/permuta`, payload).then(r => r.data),

  /** @param {{ scope?: string, ciclo_id?: number, status?: string }} [params] */
  listPermutas: (params = {}) => axios.get(`${API_URL}/permutas`, { params }).then(r => r.data),

  /**
   * @param {number} idPermuta
   * @param {{ status: 'APROVADA'|'REJEITADA', observacao_aprovador?: string, id_militar_substituto?: number }} payload
   */
  responderPermuta: (idPermuta, payload) => axios.put(`${API_URL}/permutas/${idPermuta}/responder`, payload).then(r => r.data),
};

export const servicoApi = {
  /** @param {{ items: Array<{ id_escala: number, status_presenca: string }> }} payload */
  conferenciaDigital: (payload) => axios.post(`${API_URL}/servicos/conferencia-digital`, payload).then(r => r.data),
};

export const reportApi = {
  /** @param {number|string} [cicloId] */
  getEquidadeOrcamento: (cicloId) => axios.get(`${API_URL}/reports/equidade-orcamento`, {
    params: cicloId ? { ciclo_id: cicloId } : {}
  }).then(r => r.data),
};

export const requerimentoDigitalApi = {
  obterConfiguracaoInstitucional: () =>
    axios.get(`${API_URL}/requerimentos/configuracao-institucional`).then(r => r.data),
  salvarConfiguracaoInstitucional: (payload) =>
    axios.put(`${API_URL}/requerimentos/configuracao-institucional`, payload).then(r => r.data),
  listarJanelas: () =>
    axios.get(`${API_URL}/requerimentos/janelas`).then(r => r.data),
  salvarJanela: (mesReferencia, payload) =>
    axios.put(`${API_URL}/requerimentos/janelas/${mesReferencia}`, payload).then(r => r.data),
  listarLiberacoesIndividuais: (mesReferencia) =>
    axios.get(`${API_URL}/requerimentos/janelas/${mesReferencia}/excecoes`).then(r => r.data),
  salvarLiberacaoIndividual: (mesReferencia, payload) =>
    axios.put(`${API_URL}/requerimentos/janelas/${mesReferencia}/excecoes`, payload).then(r => r.data),
  revogarLiberacaoIndividual: (mesReferencia, idMilitar) =>
    axios.delete(`${API_URL}/requerimentos/janelas/${mesReferencia}/excecoes/${idMilitar}`).then(r => r.data),
  obterDadosPdfMilitar: (idMilitar, mesReferencia) =>
    axios.get(`${API_URL}/requerimentos/assinaturas/${idMilitar}/${mesReferencia}/pdf-dados`).then(r => r.data),
  obterDadosPdfsLote: (mesReferencia) =>
    axios.get(`${API_URL}/requerimentos/assinaturas/${mesReferencia}/pdfs-lote`).then(r => r.data),
  obterDocumentoAssinadoAdmin: (idRequerimento) =>
    axios.get(`${API_URL}/requerimentos/${idRequerimento}/documento-assinado`).then(r => r.data),
  obterMeuStatus: () =>
    axios.get(`${API_URL}/meu-requerimento/status`).then(r => r.data),
  assinarMeuRequerimento: (mesReferencia, payload) =>
    axios.post(`${API_URL}/meu-requerimento/${mesReferencia}/assinar`, payload).then(r => r.data),
  assinarExclusaoRequerimento: (mesReferencia, payload) =>
    axios.post(`${API_URL}/meu-requerimento/${mesReferencia}/exclusao/assinar`, payload).then(r => r.data),
  verificarPublico: (params) =>
    axios.get(`${API_URL}/public/verificar-requerimento`, { params }).then(r => r.data),
};

