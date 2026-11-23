import { useState, useEffect } from 'react';
import { Clock, Shield, Save, PlayCircle, StopCircle, ChevronDown, ChevronUp, Calendar } from 'lucide-react';
import { requerimentoDigitalApi } from '../services/api';
import { useToast, extrairMensagemErro } from './common/ToastProvider';

function paraInputDateTimeLocal(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

/**
 * Painel de Gestão de Liberação de Requerimentos Digitais por Mês de Referência (YYYY-MM)
 * e Configuração do Comandante do Batalhão em RequerimentosAdmin.jsx.
 */
export function GestaoJanelasRequerimentoPanel() {
  const toast = useToast();
  const [expandido, setExpandido] = useState(false);
  const [janelas, setJanelas] = useState([]);
  const [salvandoMes, setSalvandoMes] = useState(null);

  // Nova janela por Mês de Referência
  const agora = new Date();
  const mesPadrao = `${agora.getFullYear()}-${String(agora.getMonth() + 2 > 12 ? 1 : agora.getMonth() + 2).padStart(2, '0')}`;
  const [novoMesRef, setNovoMesRef] = useState(mesPadrao);
  const [novaAbertura, setNovaAbertura] = useState('');
  const [novoFechamento, setNovoFechamento] = useState('');

  const [config, setConfig] = useState({
    comandante_nome: '',
    comandante_posto_quadro: 'Ten Cel QOEM',
    comandante_cargo: 'Comandante do 9º BPM',
    opm_nome: '9º BATALHÃO DE POLÍCIA MILITAR',
    comando_regional: 'COMANDO DE POLICIAMENTO DA REGIÃO SERTÃO',
    cidade_quartel: 'Delmiro Gouveia'
  });
  const [salvandoConfig, setSalvandoConfig] = useState(false);

  const carregarDados = async () => {
    try {
      const [resJanelas, resConfig] = await Promise.all([
        requerimentoDigitalApi.listarJanelas(),
        requerimentoDigitalApi.obterConfiguracaoInstitucional()
      ]);
      setJanelas(resJanelas?.data || []);
      if (resConfig?.data) {
        setConfig((prev) => ({ ...prev, ...resConfig.data }));
      }
    } catch (err) {
      toast.error(extrairMensagemErro(err, 'Erro ao carregar janelas de requerimento digital.'));
    }
  };

  useEffect(() => {
    if (expandido) carregarDados();
  }, [expandido]);

  const salvarJanelaMes = async (mesRef, abertura, fechamento, ativo) => {
    if (!mesRef || !abertura || !fechamento) {
      toast.error('Informe o Mês de Referência, a data/hora de abertura e a data/hora de fechamento.');
      return;
    }
    setSalvandoMes(mesRef);
    try {
      await requerimentoDigitalApi.salvarJanela(mesRef, {
        abertura_em: new Date(abertura).toISOString(),
        fechamento_em: new Date(fechamento).toISOString(),
        ativo: Boolean(ativo)
      });
      toast.success(ativo ? `Requerimento liberado para ${mesRef}!` : `Janela de ${mesRef} encerrada.`);
      await carregarDados();
    } catch (err) {
      toast.error(extrairMensagemErro(err, 'Erro ao salvar janela de liberação.'));
    } finally {
      setSalvandoMes(null);
    }
  };

  const salvarComandante = async (e) => {
    e.preventDefault();
    setSalvandoConfig(true);
    try {
      await requerimentoDigitalApi.salvarConfiguracaoInstitucional(config);
      toast.success('Dados do Comandante do Batalhão atualizados com sucesso!');
    } catch (err) {
      toast.error(extrairMensagemErro(err, 'Erro ao salvar dados do Comandante.'));
    } finally {
      setSalvandoConfig(false);
    }
  };

  return (
    <div style={{
      background: '#fff', borderRadius: '14px', border: '1px solid #cbd5e1',
      marginBottom: '1.25rem', overflow: 'hidden', boxShadow: '0 2px 6px rgba(15,23,42,0.05)'
    }}>
      <button
        type="button"
        onClick={() => setExpandido((v) => !v)}
        style={{
          width: '100%', padding: '0.95rem 1.25rem', border: 'none', background: '#f8fafc',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer',
          textAlign: 'left'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Clock size={19} color="#0D3878" />
          <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.95rem' }}>
            Gestão de Liberação do Requerimento Digital (Mês de Referência) & Comandante do Batalhão
          </span>
        </div>
        {expandido ? <ChevronUp size={18} color="#475569" /> : <ChevronDown size={18} color="#475569" />}
      </button>

      {expandido && (
        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Bloco 1: Comandante do Batalhão */}
          <form onSubmit={salvarComandante} style={{ background: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, color: '#0D3878', marginBottom: '0.75rem', fontSize: '0.88rem' }}>
              <Shield size={16} /> Destinatário Oficial — Comandante do Batalhão
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>Nome Completo do Comandante</label>
                <input
                  type="text"
                  value={config.comandante_nome}
                  onChange={(e) => setConfig((p) => ({ ...p, comandante_nome: e.target.value }))}
                  required
                  style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>Posto / Quadro</label>
                <input
                  type="text"
                  value={config.comandante_posto_quadro}
                  onChange={(e) => setConfig((p) => ({ ...p, comandante_posto_quadro: e.target.value }))}
                  style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>Cargo</label>
                <input
                  type="text"
                  value={config.comandante_cargo}
                  onChange={(e) => setConfig((p) => ({ ...p, comandante_cargo: e.target.value }))}
                  style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>Cidade do Quartel</label>
                <input
                  type="text"
                  value={config.cidade_quartel}
                  onChange={(e) => setConfig((p) => ({ ...p, cidade_quartel: e.target.value }))}
                  style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>
            </div>
            <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                disabled={salvandoConfig}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                  padding: '0.5rem 1rem', borderRadius: '8px', border: 'none',
                  background: '#0D3878', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.82rem'
                }}
              >
                <Save size={15} /> {salvandoConfig ? 'Salvando...' : 'Salvar Comandante'}
              </button>
            </div>
          </form>

          {/* Bloco 2: Liberar Nova Janela por Mês de Referência */}
          <div style={{ background: '#eff6ff', padding: '1rem', borderRadius: '12px', border: '1px solid #bfdbfe' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, color: '#1e3a8a', marginBottom: '0.65rem', fontSize: '0.86rem' }}>
              <Calendar size={16} /> Liberar Requerimento Digital por Mês de Referência
            </div>
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.78rem', color: '#1e40af' }}>
              Os dois ciclos operacionais que cobrem o mês selecionado (dias 01–15 e 16–31) devem estar previamente cadastrados em <strong>Ciclos</strong>.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#1e3a8a', marginBottom: '0.25rem' }}>Mês de Referência</label>
                <input
                  type="month"
                  value={novoMesRef}
                  onChange={(e) => setNovoMesRef(e.target.value)}
                  style={{ width: '100%', padding: '0.48rem 0.65rem', borderRadius: '8px', border: '1px solid #93c5fd', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#1e3a8a', marginBottom: '0.25rem' }}>Abertura</label>
                <input
                  type="datetime-local"
                  value={novaAbertura}
                  onChange={(e) => setNovaAbertura(e.target.value)}
                  style={{ width: '100%', padding: '0.48rem 0.65rem', borderRadius: '8px', border: '1px solid #93c5fd', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#1e3a8a', marginBottom: '0.25rem' }}>Fechamento</label>
                <input
                  type="datetime-local"
                  value={novoFechamento}
                  onChange={(e) => setNovoFechamento(e.target.value)}
                  style={{ width: '100%', padding: '0.48rem 0.65rem', borderRadius: '8px', border: '1px solid #93c5fd', boxSizing: 'border-box' }}
                />
              </div>
              <button
                type="button"
                disabled={salvandoMes === novoMesRef}
                onClick={() => salvarJanelaMes(novoMesRef, novaAbertura, novoFechamento, true)}
                style={{
                  display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: '0.4rem',
                  padding: '0.55rem 1rem', borderRadius: '8px', border: 'none',
                  background: '#059669', color: '#fff', fontWeight: 800, cursor: 'pointer', fontSize: '0.82rem'
                }}
              >
                <PlayCircle size={15} /> {salvandoMes === novoMesRef ? 'Validando...' : 'Liberar Mês'}
              </button>
            </div>
          </div>

          {/* Bloco 3: Janelas Configuradas */}
          {janelas.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', textAlign: 'left', color: '#334155' }}>
                    <th style={{ padding: '0.6rem' }}>Mês de Referência</th>
                    <th style={{ padding: '0.6rem' }}>Ciclos Vinculados</th>
                    <th style={{ padding: '0.6rem' }}>Status</th>
                    <th style={{ padding: '0.6rem' }}>Prazo</th>
                    <th style={{ padding: '0.6rem' }}>Assinados (Web)</th>
                    <th style={{ padding: '0.6rem' }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {janelas.map((j) => {
                    const aberta = j.status_janela === 'ABERTA';
                    return (
                      <tr key={j.mes_referencia} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '0.6rem', fontWeight: 800 }}>{j.mes_label}</td>
                        <td style={{ padding: '0.6rem', fontSize: '0.76rem', color: '#475569' }}>
                          <div>1ª quinzena: {j.ciclo_anterior_nome || '-'}</div>
                          <div>2ª quinzena: {j.ciclo_corrente_nome || '-'}</div>
                        </td>
                        <td style={{ padding: '0.6rem' }}>
                          <span style={{
                            padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800,
                            background: aberta ? '#dcfce7' : j.status_janela === 'AGENDADA' ? '#fef3c7' : '#fee2e2',
                            color: aberta ? '#166534' : j.status_janela === 'AGENDADA' ? '#92400e' : '#991b1b'
                          }}>
                            {j.status_janela}
                          </span>
                        </td>
                        <td style={{ padding: '0.6rem', fontSize: '0.76rem', color: '#334155' }}>
                          {new Date(j.abertura_em).toLocaleString('pt-BR')} até {new Date(j.fechamento_em).toLocaleString('pt-BR')}
                        </td>
                        <td style={{ padding: '0.6rem', fontWeight: 700 }}>{j.total_portal || 0}</td>
                        <td style={{ padding: '0.6rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled={salvandoMes === j.mes_referencia}
                            onClick={() => salvarJanelaMes(j.mes_referencia, paraInputDateTimeLocal(j.abertura_em), paraInputDateTimeLocal(j.fechamento_em), true)}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                              padding: '0.35rem 0.65rem', borderRadius: '6px', border: 'none',
                              background: '#059669', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.76rem'
                            }}
                          >
                            <PlayCircle size={14} /> Reabrir
                          </button>
                          <button
                            type="button"
                            disabled={salvandoMes === j.mes_referencia}
                            onClick={() => salvarJanelaMes(j.mes_referencia, paraInputDateTimeLocal(j.abertura_em), paraInputDateTimeLocal(j.fechamento_em), false)}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                              padding: '0.35rem 0.65rem', borderRadius: '6px', border: 'none',
                              background: '#dc2626', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.76rem'
                            }}
                          >
                            <StopCircle size={14} /> Encerrar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
