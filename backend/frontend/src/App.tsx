import { useState, useEffect, useCallback } from 'react'
import {
  apiUpload, apiHidraulica, apiQuantitativos,
  apiBDI, apiValidar, apiLogs, apiGerarExcel, apiSaveTrechos,
  apiGetTrechos, apiGetConfig, apiSaveConfig,
  type Trecho, type LogEntry
} from './api'

// ── Estilos inline (sem dependência de CSS externo) ─────────────────────────

const css = {
  app: { display: 'flex', flexDirection: 'column' as const, minHeight: '100vh', background: '#0f0f13', color: '#e2e8f0', fontFamily: "'Segoe UI', system-ui, sans-serif" },
  header: { background: '#1a1a2e', borderBottom: '1px solid #2d2d4e', padding: '12px 24px', display: 'flex', alignItems: 'center', gap: 16 },
  logo: { fontSize: 20, fontWeight: 700, color: '#818cf8', letterSpacing: -0.5 },
  badge: { background: '#312e81', color: '#a5b4fc', fontSize: 11, padding: '2px 8px', borderRadius: 999, fontWeight: 600 },
  statusDot: (ok: boolean) => ({ width: 8, height: 8, borderRadius: '50%', background: ok ? '#22c55e' : '#ef4444', marginLeft: 'auto' as const }),
  statusTxt: { fontSize: 12, color: '#6b7280', marginLeft: 6 },
  nav: { background: '#16162a', borderBottom: '1px solid #2d2d4e', display: 'flex', gap: 2, padding: '0 16px', overflowX: 'auto' as const },
  navBtn: (active: boolean) => ({
    padding: '10px 16px', fontSize: 13, fontWeight: 500, cursor: 'pointer',
    border: 'none', background: 'transparent',
    color: active ? '#818cf8' : '#9ca3af',
    borderBottom: active ? '2px solid #818cf8' : '2px solid transparent',
    whiteSpace: 'nowrap' as const
  }),
  main: { flex: 1, padding: 24, maxWidth: 1100, margin: '0 auto', width: '100%' },
  card: { background: '#1a1a2e', border: '1px solid #2d2d4e', borderRadius: 12, padding: 20, marginBottom: 16 },
  h2: { fontSize: 16, fontWeight: 600, color: '#c7d2fe', marginBottom: 16 },
  h3: { fontSize: 14, fontWeight: 600, color: '#a5b4fc', marginBottom: 10 },
  row: { display: 'flex', gap: 12, flexWrap: 'wrap' as const, marginBottom: 12 },
  label: { display: 'flex', flexDirection: 'column' as const, gap: 4, fontSize: 13, color: '#9ca3af', flex: '1 1 140px' },
  input: { background: '#0f0f1a', border: '1px solid #3730a3', borderRadius: 6, padding: '7px 10px', color: '#e2e8f0', fontSize: 13, outline: 'none' },
  btn: (variant: 'primary' | 'ghost' | 'danger' = 'primary') => ({
    padding: '8px 18px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
    background: variant === 'primary' ? '#4f46e5' : variant === 'danger' ? '#7f1d1d' : '#1e1b4b',
    color: variant === 'primary' ? '#fff' : variant === 'danger' ? '#fca5a5' : '#a5b4fc',
  }),
  table: { width: '100%', borderCollapse: 'collapse' as const, fontSize: 12 },
  th: { background: '#1e1b4b', padding: '8px 10px', textAlign: 'left' as const, color: '#a5b4fc', borderBottom: '1px solid #3730a3' },
  td: { padding: '7px 10px', borderBottom: '1px solid #1e1b4b', color: '#d1d5db' },
  tag: (c: string) => ({ display:'inline-block', padding:'2px 8px', borderRadius:999, fontSize:11, fontWeight:600, background: c, color:'#fff' }),
  log: { fontFamily: 'monospace', fontSize: 11, color: '#6b7280', lineHeight: 1.6 },
  logLine: (nivel: string) => ({ color: nivel === 'ERROR' ? '#f87171' : nivel === 'WARN' ? '#fbbf24' : '#6b7280' }),
  dropzone: { border: '2px dashed #3730a3', borderRadius: 12, padding: '40px 20px', textAlign: 'center' as const, cursor: 'pointer', color: '#6b7280', transition: 'all .2s' },
  ok: { color: '#22c55e' }, err: { color: '#f87171' }, warn: { color: '#fbbf24' },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  pre: { background: '#0a0a14', border: '1px solid #1e1b4b', borderRadius: 8, padding: 14, fontSize: 12, fontFamily: 'monospace', color: '#a5b4fc', overflowX: 'auto' as const, whiteSpace: 'pre-wrap' as const },
}

// ── Componentes auxiliares ───────────────────────────────────────────────────

function Spinner() {
  return <span style={{ display: 'inline-block', width: 14, height: 14, border: '2px solid #4f46e5', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite', marginRight: 8 }} />
}

function Stat({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div style={{ background: '#0f0f1a', borderRadius: 10, padding: '14px 16px', flex: '1 1 120px' }}>
      <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: '#818cf8' }}>{value}<span style={{ fontSize: 12, color: '#4b5563', marginLeft: 4 }}>{unit}</span></div>
    </div>
  )
}

// ── Páginas ──────────────────────────────────────────────────────────────────

function PageUpload({ onTrechos }: { onTrechos: (t: Trecho[]) => void }) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<string>('')
  const [drag, setDrag] = useState(false)

  const handle = useCallback(async (file: File) => {
    setLoading(true); setResult('')
    try {
      const r = await apiUpload(file)
      if (r.ok) {
        onTrechos(r.trechos)
        setResult(`✅ ${r.fonte}: ${r.tubos} trechos importados com sucesso.`)
      } else {
        setResult(`❌ Erro: ${(r as any).erro}`)
      }
    } catch (e: any) {
      setResult(`❌ ${e.message}`)
    } finally {
      setLoading(false)
    }
  }, [onTrechos])

  return (
    <div>
      <h2 style={css.h2}>📥 Upload de Arquivo</h2>
      <div style={css.card}>
        <div
          style={{ ...css.dropzone, borderColor: drag ? '#818cf8' : '#3730a3', background: drag ? '#1e1b4b' : 'transparent' }}
          onDragOver={e => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handle(f) }}
          onClick={() => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.dxf,.csv,.xlsx,.xls'; i.onchange = () => i.files?.[0] && handle(i.files[0]); i.click() }}
        >
          {loading ? <><Spinner />Processando...</> : <>
            <div style={{ fontSize: 32, marginBottom: 8 }}>📂</div>
            <div style={{ fontSize: 14, color: '#9ca3af' }}>Arraste ou clique para enviar</div>
            <div style={{ fontSize: 12, color: '#4b5563', marginTop: 6 }}>Suporta: DXF · CSV · XLSX</div>
          </>}
        </div>
        {result && <div style={{ marginTop: 14, padding: '10px 14px', background: '#0f0f1a', borderRadius: 8, fontSize: 13, color: result.startsWith('✅') ? '#22c55e' : '#f87171' }}>{result}</div>}
      </div>
      <div style={css.card}>
        <h3 style={css.h3}>Formatos aceitos</h3>
        <div style={{ fontSize: 13, color: '#9ca3af', lineHeight: 2 }}>
          <div><strong style={{ color: '#a5b4fc' }}>DXF</strong> — Exportado do Civil 3D / ProSaneamento (XDATA PH_DATTUB / PH_DATIDN)</div>
          <div><strong style={{ color: '#a5b4fc' }}>CSV</strong> — REDE_EXTRAIDO.csv com colunas: montante, jusante, extensao, dn, declividade...</div>
          <div><strong style={{ color: '#a5b4fc' }}>XLSX</strong> — Planilha com header nas primeiras 10 linhas</div>
        </div>
      </div>
    </div>
  )
}

function PageTrechos({ trechos }: { trechos: Trecho[] }) {
  return (
    <div>
      <h2 style={css.h2}>📋 Trechos ({trechos.length})</h2>
      {trechos.length === 0
        ? <div style={{ ...css.card, color: '#6b7280', textAlign: 'center', padding: 40 }}>Nenhum trecho carregado. Use a aba Upload.</div>
        : <div style={{ ...css.card, padding: 0, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={css.table}>
                <thead>
                  <tr>{['Montante','Jusante','Ext (m)','DN','Decl (‰)','Prof (m)','Material'].map(h => <th key={h} style={css.th}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {trechos.slice(0, 200).map((t, i) => (
                    <tr key={i} style={{ background: i % 2 ? '#12121e' : 'transparent' }}>
                      <td style={css.td}>{t.montante}</td>
                      <td style={css.td}>{t.jusante}</td>
                      <td style={css.td}>{Number(t.extensao).toFixed(1)}</td>
                      <td style={css.td}>{t.dn}</td>
                      <td style={css.td}>{t.declividade ? (Number(t.declividade) * 1000).toFixed(1) : '—'}</td>
                      <td style={css.td}>{t.profundidade ? Number(t.profundidade).toFixed(2) : '—'}</td>
                      <td style={css.td}>{String(t.material || 'PVC')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {trechos.length > 200 && <div style={{ padding: '8px 14px', fontSize: 12, color: '#6b7280' }}>Mostrando 200 de {trechos.length} trechos</div>}
          </div>
      }
    </div>
  )
}

function PageHidraulica() {
  const [form, setForm] = useState({ dn: '200', declividade: '5', n: '0.013', q: '0' })
  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const calc = async () => {
    setLoading(true)
    try {
      const r = await apiHidraulica(+form.dn, +form.declividade, +form.n, +form.q)
      setResult(r)
    } catch (e: any) { setResult({ erro: e.message }) }
    finally { setLoading(false) }
  }

  return (
    <div>
      <h2 style={css.h2}>🌊 Hidráulica · Manning + NBR 9649</h2>
      <div style={css.card}>
        <div style={css.row}>
          {[['DN (mm)', 'dn'], ['Declividade (‰)', 'declividade'], ['Manning n', 'n'], ['Q afluente (L/s)', 'q']].map(([label, key]) => (
            <label key={key} style={css.label}>
              {label}
              <input style={css.input} type="number" step="any" value={form[key as keyof typeof form]}
                onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
            </label>
          ))}
        </div>
        <button style={css.btn()} onClick={calc} disabled={loading}>{loading ? <Spinner /> : null}Calcular</button>
      </div>
      {result && (
        <div style={css.card}>
          {result.erro ? <div style={css.err}>❌ {result.erro}</div> : <>
            <div style={{ ...css.row, gap: 10 }}>
              <Stat label="Q plena" value={result.qf?.toFixed(2)} unit="L/s" />
              <Stat label="Velocidade" value={result.vel?.toFixed(3)} unit="m/s" />
              <Stat label="Tensão trativa" value={result.tt?.toFixed(3)} unit="Pa" />
              <Stat label="Lâmina Y/D" value={(result.yd * 100)?.toFixed(1)} unit="%" />
            </div>
            <div style={css.row}>
              <div style={{ fontSize: 13 }}>
                Velocidade: <span style={result.ok_vel ? css.ok : css.err}>{result.ok_vel ? '✅ OK (≥ 0.6 m/s)' : '❌ Abaixo do mínimo'}</span>
              </div>
              <div style={{ fontSize: 13 }}>
                Tensão trativa: <span style={result.ok_tau ? css.ok : css.err}>{result.ok_tau ? '✅ OK (≥ 1.0 Pa)' : '❌ Abaixo do mínimo'}</span>
              </div>
            </div>
          </>}
        </div>
      )}
    </div>
  )
}

function PageQuant({ trechos }: { trechos: Trecho[] }) {
  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const calc = async () => {
    if (!trechos.length) return alert('Carregue trechos primeiro (aba Upload)')
    setLoading(true)
    try { setResult(await apiQuantitativos(trechos)) }
    catch (e: any) { setResult({ erro: e.message }) }
    finally { setLoading(false) }
  }

  const totais = result?.results?.reduce((acc: any, r: any) => {
    acc.escavacao  = (acc.escavacao  || 0) + (r.escavacao  || 0)
    acc.reaterro   = (acc.reaterro   || 0) + (r.reaterro   || 0)
    acc.lastro     = (acc.lastro     || 0) + (r.lastro     || 0)
    acc.envoltorio = (acc.envoltorio || 0) + (r.envoltorio || 0)
    acc.asfalto    = (acc.asfalto    || 0) + (r.asfalto    || 0)
    acc.passeio    = (acc.passeio    || 0) + (r.passeio    || 0)
    acc.custoBDI   = (acc.custoBDI   || 0) + (r.custoBDI   || 0)
    return acc
  }, {})

  return (
    <div>
      <h2 style={css.h2}>📐 Quantitativos de Escavação</h2>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: '#9ca3af', marginBottom: 12 }}>{trechos.length} trechos carregados</div>
        <button style={css.btn()} onClick={calc} disabled={loading || !trechos.length}>
          {loading ? <Spinner /> : null}Calcular Quantitativos
        </button>
      </div>
      {result?.erro && <div style={{ ...css.card, color: '#f87171' }}>❌ {result.erro}</div>}
      {totais && (
        <div style={css.card}>
          <h3 style={css.h3}>Totais da Obra</h3>
          <div style={css.row}>
            <Stat label="Escavação"   value={(totais.escavacao  ||0).toFixed(0)} unit="m³" />
            <Stat label="Reaterro"    value={(totais.reaterro   ||0).toFixed(0)} unit="m³" />
            <Stat label="Areia/Lastro" value={(totais.lastro    ||0).toFixed(0)} unit="m³" />
            <Stat label="Envoltório"  value={(totais.envoltorio ||0).toFixed(0)} unit="m³" />
            <Stat label="Asfalto"     value={(totais.asfalto    ||0).toFixed(0)} unit="m²" />
            <Stat label="Total c/BDI" value={"R$ " + ((totais.custoBDI||0)/1000).toFixed(0) + "k"} />
          </div>
        </div>
      )}
    </div>
  )
}

function PageBDI() {
  const [form, setForm] = useState({ ac: '8.0', sg: '0.7', ri: '2.0', df: '1.5', l: '10.0', t: '3.5' })
  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const calc = async () => {
    setLoading(true)
    try { setResult(await apiBDI(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, +v])))) }
    catch (e: any) { setResult({ erro: e.message }) }
    finally { setLoading(false) }
  }

  return (
    <div>
      <h2 style={css.h2}>💰 BDI · TCU Acórdão 2622/2013</h2>
      <div style={css.card}>
        <div style={css.row}>
          {[['Adm. Central (%)', 'ac'], ['Seguros/Garantias (%)', 'sg'], ['Risco (%)', 'ri'], ['Desp. Financeiras (%)', 'df'], ['Lucro (%)', 'l'], ['Tributos (%)', 't']].map(([label, key]) => (
            <label key={key} style={css.label}>
              {label}
              <input style={css.input} type="number" step="0.1" value={form[key as keyof typeof form]}
                onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
            </label>
          ))}
        </div>
        <button style={css.btn()} onClick={calc} disabled={loading}>{loading ? <Spinner /> : null}Calcular BDI</button>
      </div>
      {result && (
        <div style={css.card}>
          {result.erro ? <div style={css.err}>❌ {result.erro}</div> : <>
            <div style={{ fontSize: 32, fontWeight: 700, color: '#818cf8', marginBottom: 8 }}>{result.bdi}%</div>
            <div style={{ fontSize: 14, color: result.status?.includes('dentro') ? '#22c55e' : '#fbbf24' }}>{result.status} da faixa TCU ({result.faixa_tcu})</div>
            <div style={{ fontSize: 11, color: '#6b7280', marginTop: 10, fontFamily: 'monospace' }}>{result.formula}</div>
          </>}
        </div>
      )}
    </div>
  )
}

function PageValidar({ trechos }: { trechos: Trecho[] }) {
  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const validar = async () => {
    if (!trechos.length) return alert('Carregue trechos primeiro')
    setLoading(true)
    try { setResult(await apiValidar(trechos)) }
    catch (e: any) { setResult({ erro: e.message }) }
    finally { setLoading(false) }
  }

  return (
    <div>
      <h2 style={css.h2}>✅ Validação ABNT NBR 9649</h2>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: '#9ca3af', marginBottom: 12 }}>{trechos.length} trechos para validar</div>
        <button style={css.btn()} onClick={validar} disabled={loading || !trechos.length}>
          {loading ? <Spinner /> : null}Validar Trechos
        </button>
      </div>
      {result?.erro && <div style={{ ...css.card, color: '#f87171' }}>❌ {result.erro}</div>}
      {result?.resultados && <>
        <div style={css.card}>
          <div style={css.row}>
            <Stat label="Total" value={result.resultados.length} />
            <Stat label="Erros" value={result.nErros} />
            <Stat label="Avisos" value={result.nAvisos} />
            <Stat label="OK" value={result.resultados.length - result.nErros} />
          </div>
        </div>
        {result.resultados.filter((r: any) => r.erros.length || r.avisos.length).slice(0, 50).map((r: any, i: number) => (
          <div key={i} style={{ ...css.card, padding: '12px 16px' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#c7d2fe', marginBottom: 6 }}>{r.montante} → {r.jusante}</div>
            {r.erros.map((e: string, j: number) => <div key={j} style={{ fontSize: 12, color: '#f87171' }}>❌ {e}</div>)}
            {r.avisos.map((a: string, j: number) => <div key={j} style={{ fontSize: 12, color: '#fbbf24' }}>⚠ {a}</div>)}
          </div>
        ))}
      </>}
    </div>
  )
}

function PageExportar({ trechos }: { trechos: Trecho[] }) {
  const [loading, setLoading] = useState('')
  const [msg, setMsg] = useState('')

  const excel = async () => {
    if (!trechos.length) return alert('Carregue trechos primeiro')
    setLoading('excel'); setMsg('')
    try { await apiGerarExcel(trechos); setMsg('✅ Excel gerado e baixado!') }
    catch (e: any) { setMsg(`❌ ${e.message}`) }
    finally { setLoading('') }
  }

  return (
    <div>
      <h2 style={css.h2}>📤 Exportar</h2>
      <div style={css.card}>
        <h3 style={css.h3}>Excel — 10 abas</h3>
        <p style={{ fontSize: 13, color: '#9ca3af', marginBottom: 14 }}>Gera planilha com trechos, quantitativos, orçamento, cronograma e hidráulica.</p>
        <button style={css.btn()} onClick={excel} disabled={loading === 'excel' || !trechos.length}>
          {loading === 'excel' ? <Spinner /> : null}⬇ Baixar Excel
        </button>
        {msg && <div style={{ marginTop: 12, fontSize: 13, color: msg.startsWith('✅') ? '#22c55e' : '#f87171' }}>{msg}</div>}
      </div>
      <div style={css.card}>
        <h3 style={css.h3}>Scripts AutoCAD / GIS</h3>
        <div style={css.row}>
          <button style={css.btn('ghost')} onClick={() => window.open('/api/exportar_lisp', '_blank')}>⬇ AutoLISP v5</button>
          <button style={css.btn('ghost')} onClick={() => window.open('/api/exportar_gms',  '_blank')}>⬇ Global Mapper Script</button>
        </div>
      </div>
    </div>
  )
}

function PageLogs() {
  const [logs, setLogs] = useState<LogEntry[]>([])

  useEffect(() => {
    const load = () => apiLogs().then(r => setLogs(r.logs.slice().reverse())).catch(() => {})
    load()
    const t = setInterval(load, 3000)
    return () => clearInterval(t)
  }, [])

  return (
    <div>
      <h2 style={css.h2}>🖥 Logs do Backend</h2>
      <div style={{ ...css.card, maxHeight: 500, overflowY: 'auto' }}>
        {logs.length === 0
          ? <div style={{ color: '#4b5563', fontSize: 13 }}>Nenhum log ainda.</div>
          : logs.map((l, i) => (
            <div key={i} style={{ ...css.log, ...css.logLine(l.nivel), marginBottom: 2 }}>
              <span style={{ color: '#374151', marginRight: 8 }}>{l.ts}</span>
              <span style={{ marginRight: 8, fontWeight: 600 }}>[{l.nivel}]</span>
              {l.msg}
            </div>
          ))
        }
      </div>
    </div>
  )
}

// ── App principal ────────────────────────────────────────────────────────────

const TABS = [
  { id: 'upload',    label: '📥 Upload' },
  { id: 'trechos',  label: '📋 Trechos' },
  { id: 'hidro',    label: '🌊 Hidráulica' },
  { id: 'quant',    label: '📐 Quantitativos' },
  { id: 'bdi',      label: '💰 BDI' },
  { id: 'validar',  label: '✅ Validar' },
  { id: 'exportar', label: '📤 Exportar' },
  { id: 'logs',     label: '🖥 Logs' },
]

export default function App() {
  const [tab, setTab] = useState('upload')
  const [trechos, setTrechos] = useState<Trecho[]>([])
  const [backendOk, setBackendOk] = useState<boolean | null>(null)

  useEffect(() => {
    const check = () =>
      fetch('/api/sinapi')
        .then(r => { setBackendOk(r.ok); return r.ok })
        .catch(() => { setBackendOk(false); return false })

    check().then(ok => {
      if (ok) {
        apiGetTrechos().then(t => { if (t.length) setTrechos(t) }).catch(() => {})
      } else {
        setTimeout(() => check().then(ok2 => {
          if (ok2) apiGetTrechos().then(t => { if (t.length) setTrechos(t) }).catch(() => {})
        }), 3000)
      }
    })
  }, [])

  const handleTrechos = useCallback((t: Trecho[]) => {
    setTrechos(t)
    apiSaveTrechos(t).catch(() => {})
    setTab('trechos')
  }, [])

  return (
    <div style={css.app}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } * { box-sizing: border-box }`}</style>

      <header style={css.header}>
        <span style={css.logo}>ConstruData</span>
        <span style={css.badge}>v15</span>
        <span style={{ fontSize: 12, color: '#4b5563' }}>Engenharia Sanitária · SABESP</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={css.statusDot(backendOk === true)} />
          <span style={css.statusTxt}>
            {backendOk === null ? 'Conectando...' : backendOk ? 'Backend OK' : 'Backend offline'}
          </span>
        </div>
      </header>

      <nav style={css.nav}>
        {TABS.map(t => (
          <button key={t.id} style={css.navBtn(tab === t.id)} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main style={css.main}>
        {backendOk === false && (
          <div style={{ ...css.card, border: '1px solid #7f1d1d', background: '#1c0a0a', marginBottom: 20 }}>
            <div style={{ fontWeight: 600, color: '#fca5a5', marginBottom: 6 }}>⚠ Backend não encontrado</div>
            <div style={{ fontSize: 13, color: '#9ca3af' }}>
              Inicie o backend com: <code style={{ background: '#0f0f1a', padding: '2px 8px', borderRadius: 4, color: '#a5b4fc' }}>python construdata_backend.py</code> na porta 5001
            </div>
          </div>
        )}

        {tab === 'upload'    && <PageUpload onTrechos={handleTrechos} />}
        {tab === 'trechos'  && <PageTrechos trechos={trechos} />}
        {tab === 'hidro'    && <PageHidraulica />}
        {tab === 'quant'    && <PageQuant trechos={trechos} />}
        {tab === 'bdi'      && <PageBDI />}
        {tab === 'validar'  && <PageValidar trechos={trechos} />}
        {tab === 'exportar' && <PageExportar trechos={trechos} />}
        {tab === 'logs'     && <PageLogs />}
      </main>
    </div>
  )
}
