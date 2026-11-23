import { useState, useEffect, useMemo } from 'react';
import { FileText, ShieldCheck, Clock, Download, Lock, CheckCircle2, AlertTriangle, Car } from 'lucide-react';
import { requerimentoDigitalApi } from '../services/api';
import { AvailabilityGridCard } from './common/AvailabilityGridCard';
import { useToast, extrairMensagemErro } from './common/ToastProvider';
import { exportarPdfRequerimentoAssinado } from '../utils/gerarPdfRequerimento';

const MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

function gerarDiasCiclo(dataInicio, dataFim) {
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
 * - Sem campo de observação
 * - Motorista via radio button (Sim / Não)
 * - Grade idêntica ao RelatorioIndividual.jsx (AvailabilityGridCard) com clique tri-estado (Vazio -> X -> S -> Vazio)
 * - Texto oficial completo baseado no modelo SSP/PMAL/9º BPM
 * - Assinatura eletrônica com confirmação de senha e exportação em PDF
 */
export function MeuRequerimentoPanel() {
  const toast = useToast();
  const [carregando, setCarregando] = useState(true);
  const [dados, setDados] = useState(null);
  const [cicloSelecionadoId, setCicloSelecionadoId] = useState(null);
  const [mapaGrade, setMapaGrade] = useState({});
  const [concorreMotorista, setConcorreMotorista] = useState(false);

  // Modal de Assinatura Eletrônica
  const [modalAssinaturaAberto, setModalAssinaturaAberto] = useState(false);
  const [aceiteDeclaracao, setAceiteDeclaracao] = useState(false);
  const [senhaAssinatura, setSenhaAssinatura] = useState('');
  const [assinando, setAssinando] = useState(false);

  const carregarStatus = async () => {
    setCarregando(true);
    try {
      const resp = await requerimentoDigitalApi.obterMeuStatus();
      setDados(resp);
      const lista = resp?.ciclos || [];
      if (lista.length > 0) {
        const aberto = lista.find((c) => c.status_janela === 'ABERTA') || lista[0];
        setCicloSelecionadoId((prev) => prev || aberto.id_ciclo);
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

  const cicloAtual = useMemo(() => {
    if (!dados?.ciclos?.length) return null;
    return dados.ciclos.find((c) => Number(c.id_ciclo) === Number(cicloSelecionadoId)) || dados.ciclos[0];
  }, [dados, cicloSelecionadoId]);

  useEffect(() => {
    if (!cicloAtual) return;
    const novoMapa = {};
    const gradeExistente = cicloAtual.requerimento?.grade || [];
    gradeExistente.forEach((item) => {
      const chave = `${String(item.dia_mes).slice(0, 10)}|${item.horario_turno}`;
      novoMapa[chave] = item.tipo === 'S' ? 'S' : 'X';
    });
    setMapaGrade(novoMapa);
    setConcorreMotorista(Boolean(cicloAtual.requerimento?.concorre_motorista));
  }, [cicloAtual]);

  const diasCiclo = useMemo(
    () => gerarDiasCiclo(cicloAtual?.data_inicio, cicloAtual?.data_fim),
    [cicloAtual]
  );

  const janelaAberta = cicloAtual?.status_janela === 'ABERTA';

  const alternarCelula = (dateKey, turno) => {
    if (!janelaAberta) return;
    const chave = `${dateKey}|${turno}`;
    setMapaGrade((prev) => {
      const atual = prev[chave];
      const proximo = { ...prev };
      if (!atual) proximo[chave] = 'X';
      else if (atual === 'X') proximo[chave] = 'S';
      else delete proximo[chave];
      return proximo;
    });
  };

  const totalX = useMemo(() => Object.values(mapaGrade).filter((v) => v === 'X').length, [mapaGrade]);
  const totalS = useMemo(() => Object.values(mapaGrade).filter((v) => v === 'S').length, [mapaGrade]);

  const confirmarAssinatura = async (e) => {
    e.preventDefault();
    if (!cicloAtual) return;
    setAssinando(true);
    try {
      const gradeArray = Object.entries(mapaGrade).map(([chave, tipo]) => {
        const [dia_mes, horario_turno] = chave.split('|');
        return { dia_mes, horario_turno, tipo };
      });
      const resp = await requerimentoDigitalApi.assinarMeuRequerimento(cicloAtual.id_ciclo, {
        concorre_motorista: concorreMotorista,
        grade: gradeArray,
        senha: senhaAssinatura,
        aceite_declaracao: aceiteDeclaracao
      });
      toast.success(`Requerimento nº ${resp?.data?.numero_requerimento} assinado eletronicamente com sucesso!`);
      setModalAssinaturaAberto(false);
      setSenhaAssinatura('');
      setAceiteDeclaracao(false);
      await carregarStatus();
    } catch (err) {
      toast.error(extrairMensagemErro(err, 'Erro ao assinar requerimento eletronicamente.'));
    } finally {
      setAssinando(false);
    }
  };

  const handleExportarPdf = async () => {
    const assinatura = cicloAtual?.requerimento?.assinatura;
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

  if (!dados?.ciclos?.length) {
    return (
      <div style={{ background: '#fff', borderRadius: '16px', padding: '2rem', border: '1px solid #e2e8f0', textAlign: 'center' }}>
        <Clock size={36} color="#94a3b8" style={{ marginBottom: '0.75rem' }} />
        <h3 style={{ margin: '0 0 0.4rem', color: '#0f172a' }}>Nenhuma janela de requerimento liberada</h3>
        <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
          Aguarde a liberação do prazo pelo operador do GSVR para realizar seu requerimento digital.
        </p>
      </div>
    );
  }

  const mil = dados.militar || {};
  const conf = dados.configuracao || {};
  const assinaturaVigente = cicloAtual?.requerimento?.assinatura;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Barra superior: Seletor de ciclo e status da janela */}
      <div style={{
        background: '#fff', borderRadius: '16px', padding: '1.25rem 1.5rem',
        border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', flexWrap: 'wrap', gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <FileText size={22} color="#0D3878" />
          <select
            value={cicloAtual?.id_ciclo || ''}
            onChange={(e) => setCicloSelecionadoId(Number(e.target.value))}
            style={{
              padding: '0.5rem 0.85rem', borderRadius: '10px', border: '1px solid #cbd5e1',
              fontWeight: 700, color: '#0f172a', background: '#f8fafc'
            }}
          >
            {dados.ciclos.map((c) => (
              <option key={c.id_ciclo} value={c.id_ciclo}>
                Ciclo {c.nome_ciclo} ({c.status_janela})
              </option>
            ))}
          </select>

          <span style={{
            padding: '0.35rem 0.75rem', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 800,
            background: janelaAberta ? '#dcfce7' : '#fee2e2',
            color: janelaAberta ? '#166534' : '#991b1b'
          }}>
            {janelaAberta ? 'JANELA ABERTA' : cicloAtual?.status_janela === 'AGENDADA' ? 'AGENDADA' : 'ENCERRADA'}
          </span>

          <span style={{ fontSize: '0.82rem', color: '#475569' }}>
            Prazo: <strong>{formatarDataHora(cicloAtual?.abertura_em)}</strong> até <strong>{formatarDataHora(cicloAtual?.fechamento_em)}</strong>
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          {assinaturaVigente && (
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
          {janelaAberta && (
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
        </div>
      </div>

      {/* Texto Oficial do Requerimento (Baseado no modelo SSP/PMAL/9º BPM) */}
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
          <span><strong>Req. nº:</strong> {cicloAtual?.requerimento?.numero_requerimento || 'Será gerado ao assinar'}</span>
          <span>Quartel em {conf.cidade_quartel || 'Delmiro Gouveia'}</span>
        </div>

        <div style={{ marginBottom: '0.85rem' }}>
          <div>Ao Ilmo.(a) Sr.(a)</div>
          <div style={{ fontWeight: 800, color: '#0f172a' }}>{conf.comandante_nome} - {conf.comandante_posto_quadro}</div>
          <div>{conf.comandante_cargo}</div>
        </div>

        <div style={{ marginBottom: '0.65rem' }}>
          <strong>Assunto:</strong> Inclusão em Escala de Serviço Voluntário Remunerado
        </div>
        <div style={{ marginBottom: '0.95rem', fontSize: '0.84rem', color: '#475569' }}>
          <strong>Referência:</strong> {dados.textos_legais?.referencia}
        </div>

        <p style={{ margin: '0 0 0.75rem' }}>Senhor Comandante,</p>
        <p style={{ margin: 0, textAlign: 'justify' }}>
          Eu, <strong>{mil.nome_completo || mil.nome_guerra}</strong> - <strong>{mil.posto_graduacao}</strong>,
          portador do CPF: <strong>{mil.cpf || '-'}</strong>, MAT. <strong>{mil.matricula || '-'}</strong>,
          N.ORD. <strong>{mil.numero_ordem || '-'}</strong>, pertencente ao <strong>{mil.opm || '9º BPM'}</strong>,
          venho mui respeitosamente requerer a V.S.ª, baseado nos termos da legislação em referência, a minha inclusão na
          relação de militares voluntários para concorrer às escalas do Serviço Voluntário Remunerado (SVR) para o ciclo{' '}
          <strong>{cicloAtual?.nome_ciclo}</strong> estando disponível nos dias e horários abaixo relacionados:
        </p>
      </div>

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

      {/* Grade de Disponibilidade (mesmo visual do RelatorioIndividual.jsx) */}
      <AvailabilityGridCard
        cycleDays={diasCiclo}
        title={`Grade de Disponibilidade — Ciclo ${cicloAtual?.nome_ciclo || ''}`}
        onCellClick={janelaAberta ? alternarCelula : undefined}
        getCellOverride={({ dateKey, turno }) => {
          const val = mapaGrade[`${dateKey}|${turno}`];
          if (val === 'X') {
            return { bg: '#2563eb', border: '#1d4ed8', color: '#fff', symbol: '✕', title: 'Disponível (X)', clickable: janelaAberta };
          }
          if (val === 'S') {
            return { bg: '#f97316', border: '#ea580c', color: '#fff', symbol: 'S', title: 'Serviço Ordinário (S)', clickable: janelaAberta };
          }
          return null;
        }}
      />

      {/* Carimbo da Assinatura Vigente (se já assinado) */}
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
              <Lock size={20} color="#0D3878" />
              <h3 style={{ margin: 0, color: '#0f172a', fontSize: '1.08rem' }}>Assinatura Eletrônica do Requerimento</h3>
            </div>

            <div style={{
              background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px',
              padding: '0.85rem', fontSize: '0.82rem', color: '#334155', lineHeight: 1.5, marginBottom: '0.9rem'
            }}>
              {dados.textos_legais?.declaracao}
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
