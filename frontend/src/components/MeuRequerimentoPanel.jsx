import { useState, useEffect, useMemo } from 'react';
import { FileText, ShieldCheck, Clock, Download, Lock, CheckCircle2, Car, AlertTriangle } from 'lucide-react';
import { requerimentoDigitalApi } from '../services/api';
import { AvailabilityGridCard } from './common/AvailabilityGridCard';
import { useToast, extrairMensagemErro } from './common/ToastProvider';
import { exportarPdfRequerimentoAssinado } from '../utils/gerarPdfRequerimento';

const MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

function gerarDiasDoMes(dataInicio, dataFim) {
  if (!dataInicio || !dataFim) return [];
  const dias = [];
  const atual = new Date(`${String(dataInicio).slice(0, 10)}T12:00:00`);
  const fim = new Date(`${String(dataFim).slice(0, 10)}T12:00:00`);
  while (atual <= fim && dias.length < 35) {
    dias.push({
      day: atual.getDate(),
      month: atual.getMonth() + 1,
      year: atual.getFullYear(),
      monthShort: MESES_CURTOS[atual.getMonth()]
    });
    atual.setDate(atual.getDate() + 1);
  }
  return dias;
}

function formatarDataHora(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

/**
 * Painel "Meu Requerimento Digital" exibido dentro de MinhasEscalas.jsx.
 * - Grade exclusivamente mensal (01 até o último dia do Mês de Referência)
 * - Sem campo de observação, sem legendas Executado/Desistência
 * - Motorista via radio button (Sim / Não)
 * - Texto oficial completo baseado no modelo SSP/PMAL/9º BPM
 * - Assinatura eletrônica com confirmação de senha e exportação em PDF
 */
export function MeuRequerimentoPanel() {
  const toast = useToast();
  const [carregando, setCarregando] = useState(true);
  const [dados, setDados] = useState(null);
  const [mesSelecionado, setMesSelecionado] = useState('');
  const [modoOperacao, setModoOperacao] = useState('INCLUSAO'); // 'INCLUSAO' | 'EXCLUSAO'
  const [mapaGrade, setMapaGrade] = useState({});
  const [selecionadosExclusao, setSelecionadosExclusao] = useState({});
  const [motivoDesistencia, setMotivoDesistencia] = useState('');
  const [concorreMotorista, setConcorreMotorista] = useState(false);

  const [modalAssinaturaAberto, setModalAssinaturaAberto] = useState(false);
  const [aceiteDeclaracao, setAceiteDeclaracao] = useState(false);
  const [senhaAssinatura, setSenhaAssinatura] = useState('');
  const [assinando, setAssinando] = useState(false);

  const carregarStatus = async () => {
    setCarregando(true);
    try {
      const resp = await requerimentoDigitalApi.obterMeuStatus();
      setDados(resp);
      const lista = resp?.meses || [];
      if (lista.length > 0) {
        const aberto = lista.find((m) => m.status_janela === 'ABERTA') || lista[0];
        setMesSelecionado((prev) => prev || aberto.mes_referencia);
      }
    } catch (err) {
      toast.error(extrairMensagemErro(err, 'Não foi possível carregar o módulo de requerimento digital.'));
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarStatus();
  }, []);

  const mesAtual = useMemo(() => {
    if (!dados?.meses?.length) return null;
    return dados.meses.find((m) => m.mes_referencia === mesSelecionado) || dados.meses[0];
  }, [dados, mesSelecionado]);

  useEffect(() => {
    if (!mesAtual) return;
    const novoMapa = {};
    const gradeExistente = mesAtual.requerimento?.grade || [];
    gradeExistente.forEach((item) => {
      const chave = `${String(item.dia_mes).slice(0, 10)}|${item.horario_turno}`;
      novoMapa[chave] = item.tipo === 'D' ? 'D' : item.tipo === 'S' ? 'S' : 'X';
    });
    setMapaGrade(novoMapa);
    setSelecionadosExclusao({});
    setMotivoDesistencia('');
    setConcorreMotorista(Boolean(mesAtual.requerimento?.concorre_motorista));
  }, [mesAtual]);

  const diasMes = useMemo(
    () => gerarDiasDoMes(mesAtual?.data_inicio, mesAtual?.data_fim),
    [mesAtual]
  );

  const diasEscaladosSet = useMemo(
    () => new Set(mesAtual?.dias_escalados || []),
    [mesAtual]
  );

  const hojeServidor = useMemo(() => {
    if (dados?.agora_servidor) return String(dados.agora_servidor).slice(0, 10);
    return new Date().toISOString().slice(0, 10);
  }, [dados]);

  const janelaAberta = mesAtual?.status_janela === 'ABERTA';
  const isModoExclusao = modoOperacao === 'EXCLUSAO';

  const alternarCelula = (dateKey, turno) => {
    const chave = `${dateKey}|${turno}`;
    if (isModoExclusao) {
      if (mapaGrade[chave] !== 'X') return;
      if (dateKey <= hojeServidor) {
        toast.info('Não é permitido desistir de datas passadas ou do dia atual.');
        return;
      }
      if (diasEscaladosSet.has(dateKey)) {
        const dataBr = dateKey.split('-').reverse().join('/');
        toast.error(`Você já está escalado no dia ${dataBr}. Procure a administração do GSVR.`);
        return;
      }
      setSelecionadosExclusao((prev) => {
        const proximo = { ...prev };
        if (proximo[chave]) delete proximo[chave];
        else proximo[chave] = true;
        return proximo;
      });
      return;
    }

    if (!janelaAberta) return;
    setMapaGrade((prev) => {
      const atual = prev[chave];
      if (atual === 'D') return prev;
      const proximo = { ...prev };
      if (!atual) proximo[chave] = 'X';
      else if (atual === 'X') proximo[chave] = 'S';
      else delete proximo[chave];
      return proximo;
    });
  };

  const totalX = useMemo(() => Object.values(mapaGrade).filter((v) => v === 'X').length, [mapaGrade]);
  const totalS = useMemo(() => Object.values(mapaGrade).filter((v) => v === 'S').length, [mapaGrade]);
  const totalD = useMemo(() => Object.values(mapaGrade).filter((v) => v === 'D').length, [mapaGrade]);
  const totalSelecionadosExclusao = useMemo(() => Object.keys(selecionadosExclusao).length, [selecionadosExclusao]);

  const confirmarAssinatura = async (e) => {
    e.preventDefault();
    if (!mesAtual) return;
    setAssinando(true);
    try {
      if (isModoExclusao) {
        const itensExclusao = Object.keys(selecionadosExclusao).map((chave) => {
          const [dia_mes, horario_turno] = chave.split('|');
          return { dia_mes, horario_turno };
        });
        const resp = await requerimentoDigitalApi.assinarExclusaoRequerimento(mesAtual.mes_referencia, {
          itens_exclusao: itensExclusao,
          motivo_desistencia: motivoDesistencia.trim(),
          senha: senhaAssinatura,
          aceite_declaracao: aceiteDeclaracao
        });
        toast.success(`Requerimento de Exclusão nº ${resp?.data?.numero_requerimento} assinado com sucesso!`);
      } else {
        const gradeArray = Object.entries(mapaGrade)
          .filter(([, tipo]) => tipo === 'X' || tipo === 'S')
          .map(([chave, tipo]) => {
            const [dia_mes, horario_turno] = chave.split('|');
            return { dia_mes, horario_turno, tipo };
          });
        const resp = await requerimentoDigitalApi.assinarMeuRequerimento(mesAtual.mes_referencia, {
          concorre_motorista: concorreMotorista,
          grade: gradeArray,
          senha: senhaAssinatura,
          aceite_declaracao: aceiteDeclaracao
        });
        toast.success(`Requerimento nº ${resp?.data?.numero_requerimento} assinado eletronicamente com sucesso!`);
      }
      setModalAssinaturaAberto(false);
      setSenhaAssinatura('');
      setAceiteDeclaracao(false);
      setSelecionadosExclusao({});
      setMotivoDesistencia('');
      await carregarStatus();
    } catch (err) {
      toast.error(extrairMensagemErro(err, 'Erro ao assinar requerimento eletronicamente.'));
    } finally {
      setAssinando(false);
    }
  };

  const handleExportarPdf = async () => {
    const assinatura = mesAtual?.requerimento?.assinatura;
    if (!assinatura) {
      toast.info('Assine o requerimento eletronicamente antes de exportar o PDF.');
      return;
    }
    try {
      await exportarPdfRequerimentoAssinado(assinatura);
    } catch (err) {
      toast.error(extrairMensagemErro(err, 'Erro ao gerar PDF do requerimento.'));
    }
  };

  if (carregando) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
        Carregando módulo de Requerimento Digital...
      </div>
    );
  }

  if (!dados?.meses?.length) {
    return (
      <div style={{ background: '#fff', borderRadius: '16px', padding: '2rem', border: '1px solid #e2e8f0', textAlign: 'center' }}>
        <Clock size={36} color="#94a3b8" style={{ marginBottom: '0.75rem' }} />
        <h3 style={{ margin: '0 0 0.4rem', color: '#0f172a' }}>Nenhuma janela de requerimento liberada</h3>
        <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
          Aguarde a liberação do mês de referência pelo operador do GSVR para realizar seu requerimento digital.
        </p>
      </div>
    );
  }

  const mil = dados.militar || {};
  const conf = dados.configuracao || {};
  const assinaturaVigente = mesAtual?.requerimento?.assinatura;
  const assinaturasExclusao = mesAtual?.requerimento?.assinaturas_exclusao || [];
  const motivoValido = motivoDesistencia.trim().length >= 10;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Seletor de Tipo de Requerimento: Inclusão vs Exclusão (Desistência D) */}
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setModoOperacao('INCLUSAO')}
          style={{
            padding: '0.6rem 1.15rem', borderRadius: '10px', fontWeight: 800, fontSize: '0.86rem', cursor: 'pointer',
            border: modoOperacao === 'INCLUSAO' ? '2px solid #0D3878' : '1px solid #cbd5e1',
            background: modoOperacao === 'INCLUSAO' ? '#0D3878' : '#fff',
            color: modoOperacao === 'INCLUSAO' ? '#fff' : '#334155'
          }}
        >
          Requerimento de Inclusão no SVR
        </button>
        <button
          type="button"
          onClick={() => setModoOperacao('EXCLUSAO')}
          style={{
            padding: '0.6rem 1.15rem', borderRadius: '10px', fontWeight: 800, fontSize: '0.86rem', cursor: 'pointer',
            border: modoOperacao === 'EXCLUSAO' ? '2px solid #dc2626' : '1px solid #fca5a5',
            background: modoOperacao === 'EXCLUSAO' ? '#dc2626' : '#fef2f2',
            color: modoOperacao === 'EXCLUSAO' ? '#fff' : '#991b1b'
          }}
        >
          Requerimento de Exclusão / Desistência (D)
        </button>
      </div>

      {/* Barra superior: Seletor de Mês de Referência e status da janela */}
      <div style={{
        background: '#fff', borderRadius: '16px', padding: '1.25rem 1.5rem',
        border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', flexWrap: 'wrap', gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <FileText size={22} color="#0D3878" />
          <select
            value={mesAtual?.mes_referencia || ''}
            onChange={(e) => setMesSelecionado(e.target.value)}
            style={{
              padding: '0.5rem 0.85rem', borderRadius: '10px', border: '1px solid #cbd5e1',
              fontWeight: 700, color: '#0f172a', background: '#f8fafc'
            }}
          >
            {dados.meses.map((m) => (
              <option key={m.mes_referencia} value={m.mes_referencia}>
                Mês {m.mes_label} ({m.status_janela})
              </option>
            ))}
          </select>

          <span style={{
            padding: '0.35rem 0.75rem', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 800,
            background: janelaAberta ? '#dcfce7' : '#fee2e2',
            color: janelaAberta ? '#166534' : '#991b1b'
          }}>
            {janelaAberta ? 'JANELA ABERTA' : mesAtual?.status_janela === 'AGENDADA' ? 'AGENDADA' : 'ENCERRADA'}
          </span>

          <span style={{ fontSize: '0.82rem', color: '#475569' }}>
            Prazo: <strong>{formatarDataHora(mesAtual?.abertura_em)}</strong> até <strong>{formatarDataHora(mesAtual?.fechamento_em)}</strong>
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          {!isModoExclusao && assinaturaVigente && (
            <button
              type="button"
              onClick={handleExportarPdf}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                padding: '0.55rem 1rem', borderRadius: '10px', border: '1px solid #0D3878',
                background: '#fff', color: '#0D3878', fontWeight: 700, cursor: 'pointer'
              }}
            >
              <Download size={16} /> Exportar PDF ({assinaturaVigente.numero_requerimento})
            </button>
          )}
          {!isModoExclusao && janelaAberta && (
            <button
              type="button"
              onClick={() => setModalAssinaturaAberto(true)}
              disabled={totalX === 0}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                padding: '0.55rem 1.15rem', borderRadius: '10px', border: 'none',
                background: totalX === 0 ? '#94a3b8' : '#0D3878', color: '#fff',
                fontWeight: 800, cursor: totalX === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              <ShieldCheck size={17} /> {assinaturaVigente ? 'Atualizar e Reassinar' : 'Assinar Requerimento'}
            </button>
          )}
          {isModoExclusao && (
            <button
              type="button"
              onClick={() => setModalAssinaturaAberto(true)}
              disabled={totalSelecionadosExclusao === 0 || !motivoValido}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                padding: '0.55rem 1.15rem', borderRadius: '10px', border: 'none',
                background: (totalSelecionadosExclusao === 0 || !motivoValido) ? '#94a3b8' : '#dc2626', color: '#fff',
                fontWeight: 800, cursor: (totalSelecionadosExclusao === 0 || !motivoValido) ? 'not-allowed' : 'pointer'
              }}
            >
              <ShieldCheck size={17} /> Assinar Exclusão ({totalSelecionadosExclusao})
            </button>
          )}
        </div>
      </div>

      {/* Texto Oficial do Requerimento */}
      <div style={{
        background: '#fff', borderRadius: '16px', padding: '1.5rem 2rem',
        border: '1px solid #e2e8f0', lineHeight: 1.55, color: '#1e293b', fontSize: '0.9rem'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
          <img src="/brasao_alagoas.png" alt="Brasão de Alagoas" style={{ height: '64px', marginBottom: '0.5rem' }} />
          <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>SECRETARIA DE ESTADO DA SEGURANÇA PÚBLICA</div>
          <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>POLÍCIA MILITAR DE ALAGOAS</div>
          <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#334155' }}>{conf.comando_regional || 'COMANDO DE POLICIAMENTO DA REGIÃO SERTÃO'}</div>
          <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#334155' }}>{conf.opm_nome || '9º BATALHÃO DE POLÍCIA MILITAR'}</div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.8rem', fontSize: '0.84rem', color: '#475569' }}>
          <span><strong>Req. nº:</strong> {mesAtual?.requerimento?.numero_requerimento || 'Será gerado ao assinar'}</span>
          <span>Quartel em {conf.cidade_quartel || 'Delmiro Gouveia'}</span>
        </div>

        <div style={{ marginBottom: '0.85rem' }}>
          <div>Ao Ilmo.(a) Sr.(a)</div>
          <div style={{ fontWeight: 800, color: '#0f172a' }}>{conf.comandante_nome} - {conf.comandante_posto_quadro}</div>
          <div>{conf.comandante_cargo}</div>
        </div>

        <div style={{ marginBottom: '0.65rem' }}>
          <strong>Assunto:</strong>{' '}
          {isModoExclusao
            ? 'Exclusão de Disponibilidade em Escala de Serviço Voluntário Remunerado'
            : 'Inclusão em Escala de Serviço Voluntário Remunerado'}
        </div>
        <div style={{ marginBottom: '0.95rem', fontSize: '0.84rem', color: '#475569' }}>
          <strong>Referência:</strong> {dados.textos_legais?.referencia}
        </div>

        <p style={{ margin: '0 0 0.75rem' }}>Senhor Comandante,</p>
        <p style={{ margin: 0, textAlign: 'justify' }}>
          Eu, <strong>{mil.nome_completo || mil.nome_guerra}</strong> - <strong>{mil.posto_graduacao}</strong>,
          portador do CPF: <strong>{mil.cpf || '-'}</strong>, MAT. <strong>{mil.matricula || '-'}</strong>,
          N.ORD. <strong>{mil.numero_ordem || '-'}</strong>, pertencente ao <strong>{mil.opm || '9º BPM'}</strong>,{' '}
          {isModoExclusao ? (
            <>
              venho mui respeitosamente requerer a V.S.ª a minha <strong>EXCLUSÃO DE DISPONIBILIDADE</strong> para concorrer às escalas do
              Serviço Voluntário Remunerado (SVR) no mês <strong>{mesAtual?.mes_label}</strong>, manifestando formalmente a desistência nos dias
              e horários assinalados com <strong>"D"</strong> (em vermelho) na grade abaixo:
            </>
          ) : (
            <>
              venho mui respeitosamente requerer a V.S.ª, baseado nos termos da legislação em referência, a minha inclusão na
              relação de militares voluntários para concorrer às escalas do Serviço Voluntário Remunerado (SVR) para o mês{' '}
              <strong>{mesAtual?.mes_label}</strong> estando disponível nos dias e horários abaixo relacionados:
            </>
          )}
        </p>
      </div>

      {/* Motivo da Desistência (obrigatório no modo Exclusão) */}
      {isModoExclusao && (
        <div style={{
          background: '#fef2f2', borderRadius: '14px', padding: '1.15rem 1.5rem',
          border: '1px solid #fca5a5', display: 'flex', flexDirection: 'column', gap: '0.6rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <label htmlFor="motivo-desistencia" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, color: '#991b1b', fontSize: '0.9rem' }}>
              <AlertTriangle size={18} color="#dc2626" />
              Motivo da Desistência (obrigatório — mínimo 10 caracteres):
            </label>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: motivoValido ? '#166534' : '#991b1b' }}>
              {motivoDesistencia.trim().length} / 10+ caracteres · {totalSelecionadosExclusao} turno(s) marcado(s) com D
            </span>
          </div>
          <textarea
            id="motivo-desistencia"
            rows={3}
            value={motivoDesistencia}
            onChange={(e) => setMotivoDesistencia(e.target.value)}
            placeholder="Descreva o motivo pelo qual não poderá mais concorrer ao SVR nos dias selecionados..."
            style={{
              width: '100%', padding: '0.7rem 0.9rem', borderRadius: '10px',
              border: '1px solid #f87171', fontSize: '0.88rem', boxSizing: 'border-box',
              background: '#fff', color: '#0f172a', resize: 'vertical'
            }}
          />
          <div style={{ fontSize: '0.78rem', color: '#7f1d1d' }}>
            Clique sobre os quadrados azuis (<strong>✕</strong>) de <strong>datas futuras</strong> em que deseja desistir para marcá-los em vermelho com <strong>D</strong>. Dias em que você já está escalado ficam bloqueados.
          </div>
        </div>
      )}

      {/* Radio Button Motorista (sem campo de observação) */}
      <div style={{
        background: '#fff', borderRadius: '14px', padding: '1rem 1.5rem',
        border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: 700, color: '#0f172a' }}>
          <Car size={20} color="#0D3878" />
          <span>Concorre como Motorista?</span>
        </div>
        <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, cursor: janelaAberta ? 'pointer' : 'not-allowed' }}>
            <input
              type="radio"
              name="concorre_motorista"
              checked={concorreMotorista === true}
              disabled={!janelaAberta}
              onChange={() => setConcorreMotorista(true)}
            />
            Sim
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, cursor: janelaAberta ? 'pointer' : 'not-allowed' }}>
            <input
              type="radio"
              name="concorre_motorista"
              checked={concorreMotorista === false}
              disabled={!janelaAberta}
              onChange={() => setConcorreMotorista(false)}
            />
            Não
          </label>
        </div>
        <div style={{ fontSize: '0.82rem', color: '#475569' }}>
          Marcados: <strong style={{ color: '#2563eb' }}>{totalX} Disponível (X)</strong> · <strong style={{ color: '#ea580c' }}>{totalS} Ordinário (S)</strong>
          {janelaAberta && <span style={{ marginLeft: '0.5rem', color: '#64748b' }}>(Clique na célula: Vazio → X → S → Vazio)</span>}
        </div>
      </div>

      {/* Grade Mensal de Disponibilidade (01..28/29/30/31) */}
      <AvailabilityGridCard
        cycleDays={diasMes}
        title={isModoExclusao ? `Grade de Exclusão (Desistência D) — ${mesAtual?.mes_label || ''}` : `Grade de Disponibilidade — ${mesAtual?.mes_label || ''}`}
        onCellClick={(isModoExclusao || janelaAberta) ? alternarCelula : undefined}
        getCellOverride={({ dateKey, turno }) => {
          const chave = `${dateKey}|${turno}`;
          const val = mapaGrade[chave];
          const marcadoParaExcluir = Boolean(selecionadosExclusao[chave]);
          if (val === 'D' || marcadoParaExcluir) {
            return {
              bg: '#dc2626',
              border: '#991b1b',
              color: '#fff',
              symbol: 'D',
              title: marcadoParaExcluir ? 'Selecionado para Desistência (D) — clique para desfazer' : 'Desistência registrada (D)',
              clickable: isModoExclusao && marcadoParaExcluir
            };
          }
          if (val === 'X') {
            const escalado = diasEscaladosSet.has(dateKey);
            const passado = dateKey <= hojeServidor;
            return {
              bg: '#2563eb',
              border: escalado && isModoExclusao ? '#f59e0b' : '#1d4ed8',
              color: '#fff',
              symbol: '✕',
              title: isModoExclusao
                ? (escalado ? 'Bloqueado: você já está escalado neste dia' : passado ? 'Bloqueado: data passada ou atual' : 'Clique para marcar Desistência (D)')
                : 'Disponível (X)',
              opacity: isModoExclusao && (escalado || passado) ? 0.55 : 1,
              clickable: isModoExclusao ? true : janelaAberta
            };
          }
          if (val === 'S') {
            return { bg: '#f97316', border: '#ea580c', color: '#fff', symbol: 'S', title: 'Serviço Ordinário (S)', clickable: !isModoExclusao && janelaAberta };
          }
          return null;
        }}
      />

      {/* Histórico de Requerimentos de Exclusão assinados no mês */}
      {assinaturasExclusao.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {assinaturasExclusao.map((ex) => (
            <div
              key={ex.id_assinatura}
              style={{
                background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '14px',
                padding: '0.9rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem'
              }}
            >
              <div style={{ fontSize: '0.83rem', color: '#7f1d1d', lineHeight: 1.45 }}>
                <div style={{ fontWeight: 800 }}>
                  Requerimento de Exclusão nº {ex.numero_requerimento} (assinado em {formatarDataHora(ex.assinado_em)})
                </div>
                {ex.motivo_desistencia && (
                  <div><strong>Motivo:</strong> {ex.motivo_desistencia}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => exportarPdfRequerimentoAssinado(ex)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                  padding: '0.45rem 0.9rem', borderRadius: '8px', border: '1px solid #dc2626',
                  background: '#fff', color: '#dc2626', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer'
                }}
              >
                <Download size={14} /> PDF Exclusão
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Carimbo da Assinatura Vigente */}
      {assinaturaVigente && (
        <div style={{
          background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '14px',
          padding: '1rem 1.25rem', display: 'flex', alignItems: 'flex-start', gap: '0.75rem'
        }}>
          <CheckCircle2 size={22} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.84rem', color: '#14532d', lineHeight: 1.45 }}>
            <div style={{ fontWeight: 800 }}>
              Requerimento nº {assinaturaVigente.numero_requerimento} assinado eletronicamente (v{assinaturaVigente.versao})
            </div>
            <div>
              Assinado em: <strong>{formatarDataHora(assinaturaVigente.assinado_em)}</strong> ·
              Identificador: <strong>{assinaturaVigente.codigo_identificador}</strong> ·
              Verificador: <strong>{assinaturaVigente.codigo_verificador}</strong> ·
              CRC: <strong>{assinaturaVigente.codigo_crc}</strong>
            </div>
            <div style={{ fontSize: '0.74rem', color: '#166534', wordBreak: 'break-all', marginTop: '0.2rem' }}>
              SHA-256: {assinaturaVigente.hash_sha256}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Assinatura Eletrônica */}
      {modalAssinaturaAberto && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 1200,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <form
            onSubmit={confirmarAssinatura}
            style={{
              background: '#fff', borderRadius: '16px', maxWidth: '540px', width: '100%',
              padding: '1.5rem', boxShadow: '0 20px 45px rgba(15, 23, 42, 0.25)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.9rem' }}>
              <Lock size={20} color={isModoExclusao ? '#dc2626' : '#0D3878'} />
              <h3 style={{ margin: 0, color: '#0f172a', fontSize: '1.08rem' }}>
                {isModoExclusao ? 'Assinatura Eletrônica — Exclusão de Disponibilidade' : 'Assinatura Eletrônica do Requerimento'}
              </h3>
            </div>

            <div style={{
              background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px',
              padding: '0.85rem', fontSize: '0.82rem', color: '#334155', lineHeight: 1.5, marginBottom: '0.9rem'
            }}>
              {isModoExclusao ? dados.textos_legais?.declaracao_exclusao : dados.textos_legais?.declaracao}
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.85rem', fontWeight: 600, color: '#0f172a', marginBottom: '1rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={aceiteDeclaracao}
                onChange={(e) => setAceiteDeclaracao(e.target.checked)}
                required
                style={{ marginTop: '3px' }}
              />
              <span>Declaro sob as penas da lei que li e concordo integralmente com os termos acima.</span>
            </label>

            <div style={{ marginBottom: '1.1rem' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Confirme sua senha de acesso ao GSVR:
              </label>
              <input
                type="password"
                value={senhaAssinatura}
                onChange={(e) => setSenhaAssinatura(e.target.value)}
                required
                placeholder="Digite sua senha"
                style={{
                  width: '100%', padding: '0.6rem 0.85rem', borderRadius: '10px',
                  border: '1px solid #cbd5e1', fontSize: '0.9rem', boxSizing: 'border-box'
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={() => setModalAssinaturaAberto(false)}
                style={{
                  padding: '0.55rem 1rem', borderRadius: '10px', border: '1px solid #cbd5e1',
                  background: '#fff', color: '#475569', fontWeight: 700, cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={assinando || !aceiteDeclaracao || !senhaAssinatura}
                style={{
                  padding: '0.55rem 1.2rem', borderRadius: '10px', border: 'none',
                  background: assinando ? '#64748b' : '#0D3878', color: '#fff',
                  fontWeight: 800, cursor: assinando ? 'wait' : 'pointer'
                }}
              >
                {assinando ? 'Assinando...' : 'Confirmar Assinatura'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
