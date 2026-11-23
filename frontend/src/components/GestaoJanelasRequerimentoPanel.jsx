import { useState, useEffect } from 'react';
import { Clock, Shield, Save, PlayCircle, StopCircle, ChevronDown, ChevronUp } from 'lucide-react';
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
 * Painel de Gestão de Liberação de Requerimentos Digitais (por Ciclo) e
 * Configuração do Comandante do Batalhão em RequerimentosAdmin.jsx.
 */
export function GestaoJanelasRequerimentoPanel() {
  const toast = useToast();
  const [expandido, setExpandido] = useState(false);
  const [janelas, setJanelas] = useState([]);
  const [edicaoJanelas, setEdicaoJanelas] = useState({});
  const [salvandoCiclo, setSalvandoCiclo] = useState(null);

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
      const lista = resJanelas?.data || [];
      setJanelas(lista);
      const mapa = {};
      lista.forEach((j) => {
        mapa[j.id_ciclo] = {
          abertura_em: paraInputDateTimeLocal(j.abertura_em),
          fechamento_em: paraInputDateTimeLocal(j.fechamento_em),
          ativo: Boolean(j.ativo)
        };
      });
      setEdicaoJanelas(mapa);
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

  const salvarJanelaCiclo = async (idCiclo, override = {}) => {
    const atual = { ...(edicaoJanelas[idCiclo] || {}), ...override };
    if (!atual.abertura_em || !atual.fechamento_em) {
      toast.error('Informe a data/hora de abertura e fechamento.');
      return;
    }
    setSalvandoCiclo(idCiclo);
    try {
      await requerimentoDigitalApi.salvarJanela(idCiclo, {
        abertura_em: new Date(atual.abertura_em).toISOString(),
        fechamento_em: new Date(atual.fechamento_em).toISOString(),
        ativo: Boolean(atual.ativo)
      });
      toast.success('Janela de liberação salva com sucesso!');
      await carregarDados();
    } catch (err) {
      toast.error(extrairMensagemErro(err, 'Erro ao salvar janela de liberação.'));
    } finally {
      setSalvandoCiclo(null);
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
            Gestão de Liberação do Requerimento Digital & Comandante do Batalhão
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

          {/* Bloco 2: Janelas por Ciclo */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: '#f1f5f9', textAlign: 'left', color: '#334155' }}>
                  <th style={{ padding: '0.6rem' }}>Ciclo</th>
                  <th style={{ padding: '0.6rem' }}>Status</th>
                  <th style={{ padding: '0.6rem' }}>Abertura</th>
                  <th style={{ padding: '0.6rem' }}>Fechamento</th>
                  <th style={{ padding: '0.6rem' }}>Origem (Web/PDF)</th>
                  <th style={{ padding: '0.6rem' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {janelas.map((j) => {
                  const ed = edicaoJanelas[j.id_ciclo] || { abertura_em: '', fechamento_em: '', ativo: false };
                  const aberta = j.status_janela === 'ABERTA';
                  return (
                    <tr key={j.id_ciclo} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '0.6rem', fontWeight: 700 }}>{j.nome_ciclo}</td>
                      <td style={{ padding: '0.6rem' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800,
                          background: aberta ? '#dcfce7' : j.status_janela === 'AGENDADA' ? '#fef3c7' : '#fee2e2',
                          color: aberta ? '#166534' : j.status_janela === 'AGENDADA' ? '#92400e' : '#991b1b'
                        }}>
                          {j.status_janela}
                        </span>
                      </td>
                      <td style={{ padding: '0.6rem' }}>
                        <input
                          type="datetime-local"
                          value={ed.abertura_em}
                          onChange={(e) => setEdicaoJanelas((p) => ({ ...p, [j.id_ciclo]: { ...ed, abertura_em: e.target.value } }))}
                          style={{ padding: '0.35rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                        />
                      </td>
                      <td style={{ padding: '0.6rem' }}>
                        <input
                          type="datetime-local"
                          value={ed.fechamento_em}
                          onChange={(e) => setEdicaoJanelas((p) => ({ ...p, [j.id_ciclo]: { ...ed, fechamento_em: e.target.value } }))}
                          style={{ padding: '0.35rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                        />
                      </td>
                      <td style={{ padding: '0.6rem', color: '#475569' }}>
                        Web: <strong>{j.total_portal || 0}</strong> · PDF: <strong>{j.total_pdf || 0}</strong>
                      </td>
                      <td style={{ padding: '0.6rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          disabled={salvandoCiclo === j.id_ciclo}
                          onClick={() => salvarJanelaCiclo(j.id_ciclo, { ativo: true })}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                            padding: '0.35rem 0.65rem', borderRadius: '6px', border: 'none',
                            background: '#059669', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.76rem'
                          }}
                        >
                          <PlayCircle size={14} /> Liberar
                        </button>
                        <button
                          type="button"
                          disabled={salvandoCiclo === j.id_ciclo}
                          onClick={() => salvarJanelaCiclo(j.id_ciclo, { ativo: false })}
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
        </div>
      )}
    </div>
  );
}
