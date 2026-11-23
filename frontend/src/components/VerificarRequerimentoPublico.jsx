import { useState, useEffect } from 'react';
import { ShieldCheck, ShieldAlert, Search } from 'lucide-react';
import { requerimentoDigitalApi } from '../services/api';

/**
 * Página pública de conferência de autenticidade de Requerimentos Digitais Assinados.
 * Acessível via URL com query params (?verificar_req=...&v=...&crc=...).
 */
export function VerificarRequerimentoPublico({ inicial }) {
  const [identificador, setIdentificador] = useState(inicial?.identificador || '');
  const [verificador, setVerificador] = useState(inicial?.verificador || '');
  const [crc, setCrc] = useState(inicial?.crc || '');
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState('');

  const consultar = async (params) => {
    setCarregando(true);
    setErro('');
    setResultado(null);
    try {
      const resp = await requerimentoDigitalApi.verificarPublico(params);
      setResultado(resp);
    } catch (err) {
      setErro(err?.response?.data?.error?.message || 'Documento não localizado ou códigos inválidos.');
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    if (inicial?.identificador && inicial?.verificador && inicial?.crc) {
      consultar(inicial);
    }
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    consultar({ identificador, verificador, crc });
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9', padding: '2rem 1rem', fontFamily: "'Inter', sans-serif" }}>
      <div style={{ maxWidth: '640px', margin: '0 auto', background: '#fff', borderRadius: '18px', padding: '2rem', boxShadow: '0 10px 30px rgba(15,23,42,0.08)' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <img src="/brasao_alagoas.png" alt="Brasão de Alagoas" style={{ height: '64px', marginBottom: '0.6rem' }} />
          <h2 style={{ margin: '0 0 0.25rem', color: '#0D3878' }}>Conferência de Autenticidade — GSVR / 9º BPM</h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem' }}>
            Validação pública de Requerimento Digital assinado eletronicamente
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <input
            type="text"
            placeholder="Código Identificador"
            value={identificador}
            onChange={(e) => setIdentificador(e.target.value)}
            required
            style={{ padding: '0.6rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1' }}
          />
          <input
            type="text"
            placeholder="Código Verificador"
            value={verificador}
            onChange={(e) => setVerificador(e.target.value)}
            required
            style={{ padding: '0.6rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1' }}
          />
          <input
            type="text"
            placeholder="Código CRC"
            value={crc}
            onChange={(e) => setCrc(e.target.value)}
            required
            style={{ padding: '0.6rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1' }}
          />
          <button
            type="submit"
            disabled={carregando}
            style={{
              gridColumn: '1 / -1', display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem',
              padding: '0.65rem 1.2rem', borderRadius: '10px', border: 'none', background: '#0D3878', color: '#fff', fontWeight: 800, cursor: 'pointer'
            }}
          >
            <Search size={16} /> {carregando ? 'Verificando...' : 'Verificar Autenticidade'}
          </button>
        </form>

        {erro && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '1rem', display: 'flex', gap: '0.65rem', color: '#991b1b', alignItems: 'center' }}>
            <ShieldAlert size={22} />
            <strong>{erro}</strong>
          </div>
        )}

        {resultado?.autentico && (
          <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '12px', padding: '1.15rem', color: '#14532d', fontSize: '0.88rem', lineHeight: 1.55 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, fontSize: '1rem', marginBottom: '0.5rem' }}>
              <ShieldCheck size={22} color="#16a34a" /> Documento Autêntico e Íntegro
            </div>
            <div><strong>Requerimento nº:</strong> {resultado.dados?.numero_requerimento} (v{resultado.dados?.versao})</div>
            <div><strong>Assinante:</strong> {resultado.dados?.assinante?.nome_completo} — {resultado.dados?.assinante?.posto_graduacao} (MAT: {resultado.dados?.assinante?.matricula})</div>
            <div><strong>Ciclo:</strong> {resultado.dados?.ciclo}</div>
            <div><strong>Destinatário:</strong> {resultado.dados?.comandante_destinatario}</div>
            <div><strong>Assinado em:</strong> {new Date(resultado.dados?.assinado_em).toLocaleString('pt-BR')}</div>
            <div style={{ fontSize: '0.75rem', wordBreak: 'break-all', marginTop: '0.35rem', color: '#166534' }}>
              <strong>SHA-256:</strong> {resultado.dados?.hash_sha256}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
