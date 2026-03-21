import { useState, useCallback, useEffect } from "react";
import { useProjectStore } from "@/store";
import { RawImport } from "@/types/core";
import { hydro, getManningN, calcDiametroMinimo, declividadeMinima } from "@/lib/engines/hydroEngine";
import { gerarCSVTrechos, gerarCSVNucleos, gerarRelatorioMD } from "@/lib/exporters";
import { CONFIG_PADRAO } from "@/types/core";
import { HeroSection } from "@/components/blocks/hero-section-dark";

// ── Estilos inline ─────────────────────────────────────────────────────────

const css = {
  app: {
    display: "flex",
    flexDirection: "column" as const,
    minHeight: "100vh",
    background: "#0f0f13",
    color: "#e2e8f0",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  header: {
    background: "#1a1a2e",
    borderBottom: "1px solid #2d2d4e",
    padding: "12px 24px",
    display: "flex",
    alignItems: "center",
    gap: 16,
  },
  logo: { fontSize: 20, fontWeight: 700, color: "#818cf8", letterSpacing: -0.5 },
  badge: {
    background: "#312e81", color: "#a5b4fc", fontSize: 11,
    padding: "2px 8px", borderRadius: 999, fontWeight: 600,
  },
  nav: {
    background: "#16162a", borderBottom: "1px solid #2d2d4e",
    display: "flex", gap: 2, padding: "0 16px", overflowX: "auto" as const,
  },
  navBtn: (active: boolean) => ({
    padding: "10px 16px", fontSize: 13, fontWeight: 500, cursor: "pointer",
    border: "none", background: "transparent",
    color: active ? "#818cf8" : "#9ca3af",
    borderBottom: active ? "2px solid #818cf8" : "2px solid transparent",
    whiteSpace: "nowrap" as const,
  }),
  main: { flex: 1, padding: 24, maxWidth: 1100, margin: "0 auto", width: "100%" },
  card: {
    background: "#1a1a2e", border: "1px solid #2d2d4e",
    borderRadius: 12, padding: 20, marginBottom: 16,
  },
  h2: { fontSize: 16, fontWeight: 600, color: "#c7d2fe", marginBottom: 16 },
  h3: { fontSize: 14, fontWeight: 600, color: "#a5b4fc", marginBottom: 10 },
  row: { display: "flex", gap: 12, flexWrap: "wrap" as const, marginBottom: 12 },
  label: {
    display: "flex", flexDirection: "column" as const, gap: 4,
    fontSize: 13, color: "#9ca3af", flex: "1 1 140px",
  },
  input: {
    background: "#0f0f1a", border: "1px solid #3730a3", borderRadius: 6,
    padding: "7px 10px", color: "#e2e8f0", fontSize: 13, outline: "none",
  },
  btn: (variant: "primary" | "ghost" | "danger" = "primary") => ({
    padding: "8px 18px", borderRadius: 8, border: "none", cursor: "pointer",
    fontSize: 13, fontWeight: 600,
    background: variant === "primary" ? "#4f46e5" : variant === "danger" ? "#7f1d1d" : "#1e1b4b",
    color: variant === "primary" ? "#fff" : variant === "danger" ? "#fca5a5" : "#a5b4fc",
  }),
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 12 },
  th: {
    background: "#1e1b4b", padding: "8px 10px", textAlign: "left" as const,
    color: "#a5b4fc", borderBottom: "1px solid #3730a3",
  },
  td: { padding: "7px 10px", borderBottom: "1px solid #1e1b4b", color: "#d1d5db" },
  tag: (c: string) => ({
    display: "inline-block", padding: "2px 8px", borderRadius: 999,
    fontSize: 11, fontWeight: 600, background: c, color: "#fff",
  }),
  dropzone: {
    border: "2px dashed #3730a3", borderRadius: 12, padding: "40px 20px",
    textAlign: "center" as const, cursor: "pointer", color: "#6b7280", transition: "all .2s",
  },
  ok: { color: "#22c55e" },
  err: { color: "#f87171" },
  warn: { color: "#fbbf24" },
  grid2: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 },
  pre: {
    background: "#0a0a14", border: "1px solid #1e1b4b", borderRadius: 8,
    padding: 14, fontSize: 12, fontFamily: "monospace", color: "#a5b4fc",
    overflowX: "auto" as const, whiteSpace: "pre-wrap" as const,
  },
};

// ── Helpers ─────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <span style={{
      display: "inline-block", width: 14, height: 14,
      border: "2px solid #4f46e5", borderTopColor: "transparent",
      borderRadius: "50%", animation: "spin 0.7s linear infinite", marginRight: 8,
    }} />
  );
}

function Stat({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div style={{ background: "#0f0f1a", borderRadius: 10, padding: "14px 16px", flex: "1 1 120px" }}>
      <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: "#818cf8" }}>
        {value}<span style={{ fontSize: 12, color: "#4b5563", marginLeft: 4 }}>{unit}</span>
      </div>
    </div>
  );
}

function downloadBlob(content: string, filename: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Component: Gerar NS (após upload DXF v5) ────────────────────────────────

function PageGerarNS({ uploadId, meta }: { uploadId: string; meta: any }) {
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [arquivos, setArquivos] = useState<any[]>([]);
  const [nucleo, setNucleo] = useState("Nucleo");
  const [maxNs, setMaxNs] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  const iniciar = async () => {
    setLoading(true);
    try {
      const { apiV5Processar } = await import("@/api");
      const r = await apiV5Processar(uploadId, nucleo, maxNs);
      setJobId(r.job_id);
      setStatus("queued");
    } catch (e: any) {
      setStatus(`Erro: ${e.message}`);
    }
    setLoading(false);
  };

  // Polling do job (max 5min = 150 tentativas de 2s)
  const [pollCount, setPollCount] = useState(0);
  useEffect(() => {
    if (!jobId || status === "done" || status.startsWith("Erro")) return;
    if (pollCount > 150) {
      setStatus("Erro: Timeout — processamento demorou mais de 5 minutos");
      return;
    }
    const timer = setInterval(async () => {
      try {
        const { apiV5JobStatus } = await import("@/api");
        const r = await apiV5JobStatus(jobId);
        setStatus(r.status);
        setPollCount((c) => c + 1);
        if (r.status === "done" && r.arquivos) {
          setArquivos(r.arquivos);
          clearInterval(timer);
        }
        if (r.status === "error") {
          setStatus(`Erro: ${r.erro}`);
          clearInterval(timer);
        }
      } catch (e: any) {
        setPollCount((c) => c + 1);
        console.warn("Polling falhou:", e.message);
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [jobId, status, pollCount]);

  const iconeTipo: Record<string, string> = {
    ".pdf": "PDF", ".xlsx": "Excel", ".html": "HTML",
    ".json": "JSON", ".ifc": "IFC", ".geojson": "GeoJSON",
  };

  return (
    <div style={css.card}>
      <h3 style={css.h3}>NOVA NS v5 — Gerar Documentos</h3>
      <div style={css.row}>
        <Stat label="PVs Reais" value={meta.n_pvs_reais} />
        <Stat label="Trechos" value={meta.n_trechos} />
        <Stat label="Tipo" value={meta.tipo} />
      </div>
      <div style={{ ...css.row, alignItems: "flex-end", marginTop: 12 }}>
        <label style={css.label}>
          Nome do Nucleo
          <input style={css.input} value={nucleo} onChange={(e) => setNucleo(e.target.value)} />
        </label>
        <label style={css.label}>
          Max NS (vazio = todas)
          <input style={{ ...css.input, width: 80 }} type="number" placeholder="Todas"
            value={maxNs ?? ""} onChange={(e) => setMaxNs(e.target.value ? Number(e.target.value) : undefined)} />
        </label>
        <button style={css.btn("primary")} onClick={iniciar} disabled={loading || status === "processing"}>
          {loading ? "Enviando..." : status === "processing" ? "Processando..." : "Gerar NS Completa"}
        </button>
      </div>

      {status && (
        <div style={{ marginTop: 12, fontSize: 13, color: status === "done" ? "#22c55e" : status.startsWith("Erro") ? "#f87171" : "#fbbf24" }}>
          Status: {status === "processing" ? "Gerando PDFs, Excel, HTML, IFC..." : status}
        </div>
      )}

      {arquivos.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, color: "#22c55e", marginBottom: 8 }}>
            {arquivos.length} arquivos gerados!
          </div>
          <div style={{ maxHeight: 300, overflow: "auto" }}>
            <table style={css.table}>
              <thead>
                <tr>
                  <th style={css.th}>Tipo</th>
                  <th style={css.th}>Arquivo</th>
                  <th style={css.th}>Tam</th>
                  <th style={css.th}></th>
                </tr>
              </thead>
              <tbody>
                {arquivos.map((a, i) => (
                  <tr key={i}>
                    <td style={css.td}>
                      <span style={css.tag(a.tipo === ".pdf" ? "#7c3aed" : a.tipo === ".xlsx" ? "#059669" : a.tipo === ".html" ? "#2563eb" : "#6b7280")}>
                        {iconeTipo[a.tipo] || a.tipo}
                      </span>
                    </td>
                    <td style={css.td}>{a.nome}</td>
                    <td style={css.td}>{a.tamanho_kb}KB</td>
                    <td style={css.td}>
                      <button
                        style={{ ...css.btn("ghost"), padding: "4px 10px", fontSize: 11 }}
                        onClick={async () => {
                          const { apiV5Download } = await import("@/api");
                          apiV5Download(jobId!, a.caminho);
                        }}
                      >
                        Baixar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page: Upload ────────────────────────────────────────────────────────────

function PageUpload() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");
  const [drag, setDrag] = useState(false);
  const importarArquivo = useProjectStore((s) => s.importarArquivo);
  const storeResumo = useProjectStore((s) => s.resumo);
  const storeErros = useProjectStore((s) => s.erros);
  const etapaPipeline = useProjectStore((s) => s.etapaPipeline);

  const [v5Result, setV5Result] = useState<any>(null);

  const handle = useCallback(async (file: File) => {
    setLoading(true);
    setResult("");
    setV5Result(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";

      // DXF: enviar para backend v5 (ezdxf + XDATA + snap adaptativo)
      if (ext === "dxf") {
        const { apiV5UploadDXF } = await import("@/api");
        const r = await apiV5UploadDXF(file);
        setV5Result(r);
        // Converter v5 -> CSV com TODOS os campos (incluindo hidraulica/custos)
        const header = "montante,jusante,extensao,dn,declividade,profundidade,material,rua,ct_montante,ct_jusante,cf_montante,cf_jusante,prof_montante,prof_jusante,velocidade,vazao,tensao_trativa,status_hidraulico,custo_total";
        const rows = r.trechos.map((t: any) =>
          [t.pvInicio, t.pvFim, t.comprimento_m, t.dn_mm || 200,
           t.decliv_m_m || 0, t.prof_ini || 1.5, t.material || "PVC", t.rua || "",
           t.ct_ini ?? "", t.ct_fim ?? "", t.cf_ini ?? "", t.cf_fim ?? "",
           t.prof_ini ?? "", t.prof_fim ?? "",
           t.vel_ms ?? "", t.vazao_ls ?? "", t.tau_pa ?? "",
           t.status_hid ?? "", t.custo_total ?? ""].join(",")
        );
        importarArquivo([header, ...rows].join("\n"), file.name.replace(".dxf", ".csv"));
        setResult(`DXF processado via NOVA NS v5: ${r.meta.n_pvs_reais} PVs reais, ${r.meta.n_trechos} trechos (${r.meta.tipo})`);
        return;
      }

      const formatosTexto = ["csv", "tsv", "geojson", "json"];
      const formatosBinario = ["xlsx", "xls"];

      if (formatosTexto.includes(ext)) {
        const text = await file.text();
        importarArquivo(text, file.name);
      } else if (formatosBinario.includes(ext)) {
        const buf = await file.arrayBuffer();
        importarArquivo(buf, file.name);
      } else if (ext === "shp" || ext === "gpkg") {
        setResult(`Formato .${ext}: use QGIS para converter para GeoJSON primeiro.`);
        setLoading(false);
        return;
      } else {
        setResult(`Formato .${ext} nao reconhecido. Formatos aceitos: DXF, CSV, XLSX, GeoJSON.`);
        setLoading(false);
        return;
      }
      setResult(`Arquivo ${file.name} processado com sucesso!`);
    } catch (e: any) {
      setResult(`Erro: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [importarArquivo]);

  return (
    <div>
      <h2 style={css.h2}>Upload de Arquivo</h2>
      <div style={css.card}>
        <div
          style={{ ...css.dropzone, borderColor: drag ? "#818cf8" : "#3730a3", background: drag ? "#1e1b4b" : "transparent" }}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]); }}
          onClick={() => { const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".dxf,.csv,.tsv,.xlsx,.xls,.geojson,.json,.shp,.gpkg"; inp.onchange = () => { if (inp.files?.[0]) handle(inp.files[0]); }; inp.click(); }}
        >
          {loading ? <Spinner /> : null}
          <div style={{ fontSize: 15, marginBottom: 8 }}>Arraste o arquivo aqui ou clique para selecionar</div>
          <div style={{ fontSize: 12, color: "#4b5563" }}>
            DXF (Civil 3D) | CSV/TSV | Excel (XLSX) | GeoJSON
          </div>
        </div>
        {result && (
          <div style={{ marginTop: 12, fontSize: 13, color: result.startsWith("Erro") ? "#f87171" : "#22c55e" }}>
            {result}
          </div>
        )}
        {storeErros.length > 0 && (
          <div style={{ marginTop: 8, fontSize: 12, color: "#f87171" }}>
            {storeErros.map((e, i) => <div key={i}>{e}</div>)}
          </div>
        )}
        {etapaPipeline && <div style={{ marginTop: 8, fontSize: 12, color: "#6b7280" }}>{etapaPipeline}</div>}
      </div>

      {storeResumo && (
        <div style={css.card}>
          <h3 style={css.h3}>Pipeline concluido</h3>
          <div style={css.row}>
            <Stat label="Trechos" value={storeResumo.totalTrechos} />
            <Stat label="Extensao" value={storeResumo.extensaoTotal_m.toLocaleString("pt-BR")} unit="m" />
            <Stat label="Custo Total" value={`R$ ${storeResumo.custoTotal.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`} />
            <Stat label="Equipes" value={storeResumo.numEquipes} />
          </div>
        </div>
      )}

      {v5Result && (
        <PageGerarNS uploadId={v5Result.upload_id} meta={v5Result.meta} />
      )}

      <div style={css.card}>
        <h3 style={css.h3}>Formatos aceitos</h3>
        <div style={{ fontSize: 13, color: "#9ca3af", lineHeight: 2 }}>
          <div><span style={{ color: "#818cf8", fontWeight: 600 }}>DXF</span> — Arquivo AutoCAD Civil 3D com PVs, trechos, cotas (TEXT/MTEXT com "PV")</div>
          <div><span style={{ color: "#818cf8", fontWeight: 600 }}>CSV</span> — Tabela de trechos (MONTANTE, JUSANTE, EXT, DN, CT, GI...) ou nucleos (TAG, LIG_AGUA, LIG_ESGOTO)</div>
          <div><span style={{ color: "#818cf8", fontWeight: 600 }}>XLSX</span> — Planilha SABESP com abas DETALHAMENTO, TRECHOS ou TODOS_NUCLEOS</div>
          <div><span style={{ color: "#818cf8", fontWeight: 600 }}>GeoJSON</span> — Features com propriedades TAG/AGUA_REGULARIZAR (nucleos QGIS) ou montante/jusante (trechos)</div>
        </div>
      </div>
      <div style={css.card}>
        <h3 style={css.h3}>Exemplo CSV (trechos)</h3>
        <pre style={css.pre}>{`MONTANTE,JUSANTE,EXT.(M),DN(MM),MATERIAL,PROF INI,PROF FIM,CT MONT.,CT JUS.,GI MONT.,GI JUS.,PAVIMENTO,AREA
PV-001,PV-002,45.5,200,PVC,1.50,1.80,100.00,99.50,98.50,97.70,CIMENTADO,Centro
PV-002,PV-003,32.0,200,PVC,1.80,2.10,99.50,99.00,97.70,96.90,ASFALTO,Centro`}</pre>
      </div>
      <div style={css.card}>
        <h3 style={css.h3}>Exemplo CSV (nucleos)</h3>
        <pre style={css.pre}>{`TAG,NOME,SETOR,LIG_AGUA,LIG_ESG,DOMIC,MUNICIPIO
N-SA-001,Vila Mathias,Santos,120,95,200,SANTOS
N-SA-002,Gonzaga,Santos,85,70,150,SANTOS`}</pre>
      </div>
    </div>
  );
}

// ── Page: Dashboard ─────────────────────────────────────────────────────────

function PageDashboard() {
  const resumo = useProjectStore((s) => s.resumo);
  const trechos = useProjectStore((s) => s.trechos);
  const heatmap = useProjectStore((s) => s.heatmap);
  const etapa = useProjectStore((s) => s.etapaPipeline);

  if (!resumo) {
    return (
      <div>
        <h2 style={css.h2}>Dashboard</h2>
        <div style={css.card}>
          <div style={{ color: "#6b7280", fontSize: 14 }}>
            Importe um arquivo para ver o dashboard com KPIs calculados automaticamente pelo pipeline.
          </div>
        </div>
      </div>
    );
  }

  const okCount = trechos.filter((t) => t.okGeral).length;
  const falhaCount = trechos.length - okCount;

  return (
    <div>
      <h2 style={css.h2}>Dashboard {etapa && <span style={{ fontSize: 11, color: "#6b7280" }}>({etapa})</span>}</h2>
      <div style={{ ...css.row, marginBottom: 20 }}>
        <Stat label="Trechos" value={resumo.totalTrechos} />
        <Stat label="Extensao" value={resumo.extensaoTotal_m.toLocaleString("pt-BR")} unit="m" />
        <Stat label="Custo Total" value={`R$ ${resumo.custoTotal.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`} />
        <Stat label="Equipes" value={resumo.numEquipes} />
        <Stat label="Semanas" value={resumo.totalSemanas} />
      </div>

      <div style={css.grid2}>
        <div style={css.card}>
          <h3 style={css.h3}>Hidraulica</h3>
          <div style={{ fontSize: 13 }}>
            <span style={css.ok}>{okCount} OK</span> /{" "}
            <span style={css.err}>{falhaCount} falha</span> de {trechos.length} trechos
          </div>
        </div>
        <div style={css.card}>
          <h3 style={css.h3}>Heatmap Urgencia</h3>
          {heatmap.map((h: any) => (
            <div key={h.nivel} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
              <span style={css.tag(h.cor || "#666")}>{h.nivel}</span>
              <span>{h.nucleos} nucleos - R$ {((h.custo || 0) / 1e6).toFixed(1)}M</span>
            </div>
          ))}
        </div>
      </div>

      <div style={css.card}>
        <h3 style={css.h3}>Gantt Financeiro (por semana)</h3>
        <div style={{ overflowX: "auto" }}>
          <table style={css.table}>
            <thead>
              <tr>
                <th style={css.th}>Semana</th>
                <th style={css.th}>Rede</th>
                <th style={css.th}>PV</th>
                <th style={css.th}>Ramal</th>
                <th style={css.th}>Pavim</th>
                <th style={css.th}>Total</th>
                <th style={css.th}>Acumulado</th>
              </tr>
            </thead>
            <tbody>
              {useProjectStore.getState().ganttFinanceiro.slice(0, 20).map((g: any, i: number) => (
                <tr key={i} style={{ background: i % 2 ? "#12121e" : "transparent" }}>
                  <td style={css.td}>{g.semana}</td>
                  <td style={css.td}>{g.rede?.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                  <td style={css.td}>{g.pv?.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                  <td style={css.td}>{g.ramal?.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                  <td style={css.td}>{g.pavim?.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                  <td style={css.td}>{g.total?.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                  <td style={{ ...css.td, fontWeight: 600 }}>{g.acumulado?.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Page: Trechos ───────────────────────────────────────────────────────────

function PageTrechos() {
  const trechos = useProjectStore((s) => s.trechos);

  if (!trechos.length) {
    return <div><h2 style={css.h2}>Trechos</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro (aba Upload).</div></div></div>;
  }

  return (
    <div>
      <h2 style={css.h2}>Trechos ({trechos.length})</h2>
      <div style={{ ...css.card, overflowX: "auto" }}>
        <table style={css.table}>
          <thead>
            <tr>
              {["ID", "PV Ini", "PV Fim", "Rua", "Ext (m)", "DN", "Mat", "Prof (m)", "Decl (m/m)", "Vel (m/s)", "TT (Pa)", "y/D (%)", "Status"].map(h => (
                <th key={h} style={css.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trechos.slice(0, 100).map((t, i) => (
              <tr key={t.id} style={{ background: i % 2 ? "#12121e" : "transparent" }}>
                <td style={css.td}>{t.id}</td>
                <td style={css.td}>{t.pvInicio}</td>
                <td style={css.td}>{t.pvFim}</td>
                <td style={css.td}>{t.nomeRua}</td>
                <td style={css.td}>{t.comprimento_m}</td>
                <td style={css.td}>{t.dn_mm}</td>
                <td style={css.td}>{t.material}</td>
                <td style={css.td}>{t.profMedia_m?.toFixed(2)}</td>
                <td style={css.td}>{t.declividade?.toFixed(4)}</td>
                <td style={css.td}>{t.velocidadeManning?.toFixed(3)}</td>
                <td style={css.td}>{t.tensaoTrativaPA?.toFixed(2)}</td>
                <td style={css.td}>{t.lamina_yd?.toFixed(1)}</td>
                <td style={css.td}>
                  <span style={t.okGeral ? css.ok : css.err}>{t.okGeral ? "OK" : "FALHA"}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Page: Hidraulica (100% client-side) ─────────────────────────────────────

function PageHidraulica() {
  const [form, setForm] = useState({ dn: "200", declividade: "5", n: "0.013", q: "0" });
  const [result, setResult] = useState<any>(null);

  const calc = () => {
    const dn_mm = +form.dn;
    const I = +form.declividade / 1000; // permilagem para m/m
    const n = +form.n;
    const Q = +form.q;
    const D_m = dn_mm / 1000;
    const res = hydro(D_m, I, n, Q);

    const velMin = 0.6;
    const ttMin = 1.0;
    const ydMax = 75;
    const ok_vel = res.vel >= velMin || Q === 0;
    const ok_tau = res.tt >= ttMin;
    const ok_yd = res.yd <= ydMax || Q === 0;
    const dn_min = calcDiametroMinimo(Q, I, n);
    const i_min = declividadeMinima(Q);

    setResult({ ...res, ok_vel, ok_tau, ok_yd, dn_min, i_min });
  };

  return (
    <div>
      <h2 style={css.h2}>Hidraulica - Manning + NBR 9649</h2>
      <div style={css.card}>
        <div style={css.row}>
          {([["DN (mm)", "dn"], ["Declividade (permil)", "declividade"], ["Manning n", "n"], ["Q afluente (L/s)", "q"]] as const).map(([label, key]) => (
            <label key={key} style={css.label}>
              {label}
              <input style={css.input} type="number" step="any"
                value={form[key]} onChange={(e) => setForm(f => ({ ...f, [key]: e.target.value }))} />
            </label>
          ))}
        </div>
        <button style={css.btn()} onClick={calc}>Calcular</button>
      </div>
      {result && (
        <div style={css.card}>
          <div style={{ ...css.row, gap: 10 }}>
            <Stat label="Q plena" value={result.qP?.toFixed(2)} unit="L/s" />
            <Stat label="Velocidade" value={result.vel?.toFixed(3)} unit="m/s" />
            <Stat label="Tensao trativa" value={result.tt?.toFixed(3)} unit="Pa" />
            <Stat label="Lamina Y/D" value={result.yd?.toFixed(1)} unit="%" />
          </div>
          <div style={css.row}>
            <div style={{ fontSize: 13 }}>
              Velocidade: <span style={result.ok_vel ? css.ok : css.err}>
                {result.ok_vel ? "OK (>= 0.6 m/s)" : "Abaixo do minimo"}
              </span>
            </div>
            <div style={{ fontSize: 13 }}>
              Tensao trativa: <span style={result.ok_tau ? css.ok : css.err}>
                {result.ok_tau ? "OK (>= 1.0 Pa)" : "Abaixo do minimo"}
              </span>
            </div>
            <div style={{ fontSize: 13 }}>
              Lamina: <span style={result.ok_yd ? css.ok : css.err}>
                {result.ok_yd ? "OK (<= 75%)" : "Acima do maximo"}
              </span>
            </div>
          </div>
          {result.dn_min > 0 && +form.q > 0 && (
            <div style={{ fontSize: 12, color: "#6b7280", marginTop: 8 }}>
              DN minimo para Q={form.q} L/s: {result.dn_min} mm | I minima: {(result.i_min * 1000).toFixed(2)} permil
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Page: Quantitativos (store) ─────────────────────────────────────────────

function PageQuant() {
  const trechos = useProjectStore((s) => s.trechos);

  if (!trechos.length) {
    return <div><h2 style={css.h2}>Quantitativos de Escavacao</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }

  const totais = trechos.reduce((acc, t) => ({
    escavacao: acc.escavacao + t.escavacao_m3,
    reaterro: acc.reaterro + t.reaterro_m3,
    lastro: acc.lastro + t.lastro_m3,
    envoltorio: acc.envoltorio + t.envoltorio_m3,
    brita: acc.brita + t.brita_m3,
    asfalto: acc.asfalto + t.asfalto_m2,
    passeio: acc.passeio + t.passeio_m2,
    escoramento: acc.escoramento + t.escoramento_m2,
  }), { escavacao: 0, reaterro: 0, lastro: 0, envoltorio: 0, brita: 0, asfalto: 0, passeio: 0, escoramento: 0 });

  return (
    <div>
      <h2 style={css.h2}>Quantitativos de Escavacao</h2>
      <div style={css.card}>
        <div style={css.row}>
          <Stat label="Escavacao" value={totais.escavacao.toFixed(0)} unit="m3" />
          <Stat label="Reaterro" value={totais.reaterro.toFixed(0)} unit="m3" />
          <Stat label="Lastro" value={totais.lastro.toFixed(0)} unit="m3" />
          <Stat label="Envoltorio" value={totais.envoltorio.toFixed(0)} unit="m3" />
          <Stat label="Brita" value={totais.brita.toFixed(0)} unit="m3" />
          <Stat label="Asfalto" value={totais.asfalto.toFixed(0)} unit="m2" />
        </div>
      </div>
      <div style={{ ...css.card, overflowX: "auto" }}>
        <table style={css.table}>
          <thead>
            <tr>
              {["Trecho", "Ext(m)", "Larg(m)", "Escav(m3)", "Reaterro(m3)", "Lastro(m3)", "Asfalto(m2)", "PVs"].map(h => (
                <th key={h} style={css.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trechos.slice(0, 50).map((t, i) => (
              <tr key={t.id} style={{ background: i % 2 ? "#12121e" : "transparent" }}>
                <td style={css.td}>{t.pvInicio}-{t.pvFim}</td>
                <td style={css.td}>{t.comprimento_m}</td>
                <td style={css.td}>{t.larguraVala_m}</td>
                <td style={css.td}>{t.escavacao_m3}</td>
                <td style={css.td}>{t.reaterro_m3}</td>
                <td style={css.td}>{t.lastro_m3}</td>
                <td style={css.td}>{t.asfalto_m2}</td>
                <td style={css.td}>{t.numPVs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Page: Orcamento (store) ─────────────────────────────────────────────────

function PageOrcamento() {
  const trechos = useProjectStore((s) => s.trechos);
  const resumo = useProjectStore((s) => s.resumo);

  if (!trechos.length) {
    return <div><h2 style={css.h2}>Orcamento SINAPI + BDI</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }

  const custoTotal = trechos.reduce((s, t) => s + t.totalComBDI, 0);

  return (
    <div>
      <h2 style={css.h2}>Orcamento SINAPI + BDI</h2>
      <div style={{ ...css.row, marginBottom: 16 }}>
        <Stat label="Custo Total c/ BDI" value={`R$ ${custoTotal.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`} />
        <Stat label="Custo/metro" value={`R$ ${(custoTotal / (resumo?.extensaoTotal_m || 1)).toFixed(2)}`} />
      </div>
      <div style={css.card}>
        <div style={{ overflowX: "auto" }}>
          <table style={css.table}>
            <thead>
              <tr>
                {["Trecho", "Ext(m)", "Tubo", "Escav", "PV", "Pavim", "Subtotal", "BDI", "Total"].map(h => (
                  <th key={h} style={css.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trechos.slice(0, 50).map((t, i) => (
                <tr key={t.id} style={{ background: i % 2 ? "#12121e" : "transparent" }}>
                  <td style={css.td}>{t.pvInicio}-{t.pvFim}</td>
                  <td style={css.td}>{t.comprimento_m}</td>
                  <td style={css.td}>{t.custoTubo.toFixed(0)}</td>
                  <td style={css.td}>{t.custoEscavacao.toFixed(0)}</td>
                  <td style={css.td}>{t.custoPV.toFixed(0)}</td>
                  <td style={css.td}>{t.custoPavimentacao.toFixed(0)}</td>
                  <td style={css.td}>{t.subtotalSemBDI.toFixed(0)}</td>
                  <td style={css.td}>{t.valorBDI.toFixed(0)}</td>
                  <td style={{ ...css.td, fontWeight: 600 }}>{t.totalComBDI.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Page: BDI (100% client-side) ────────────────────────────────────────────

function PageBDI() {
  const [form, setForm] = useState({ ac: "8.0", sg: "0.7", ri: "2.0", df: "5.5", l: "8.5", t: "3.65" });
  const [result, setResult] = useState<any>(null);

  const calc = () => {
    const ac = +form.ac / 100;
    const sg = +form.sg / 100;
    const ri = +form.ri / 100;
    const df = +form.df / 100;
    const l  = +form.l / 100;
    const t  = +form.t / 100;
    // BDI = [(1+AC+SG+RI)×(1+DF)×(1+L)] / (1-T) - 1
    const bdi = ((1 + ac + sg + ri) * (1 + df) * (1 + l)) / (1 - t) - 1;
    const bdiPct = (bdi * 100).toFixed(2);
    const dentro = +bdiPct >= 20 && +bdiPct <= 30;

    setResult({
      bdi: bdiPct,
      status: dentro ? "Dentro" : "Fora",
      faixa_tcu: "20,34% a 29,89%",
      formula: `BDI = [(1+${form.ac}%+${form.sg}%+${form.ri}%) x (1+${form.df}%) x (1+${form.l}%)] / (1-${form.t}%) - 1 = ${bdiPct}%`,
    });
  };

  return (
    <div>
      <h2 style={css.h2}>BDI - TCU Acordao 2622/2013</h2>
      <div style={css.card}>
        <div style={css.row}>
          {([["Adm. Central (%)", "ac"], ["Seguros/Garantias (%)", "sg"], ["Risco (%)", "ri"],
            ["Desp. Financeiras (%)", "df"], ["Lucro (%)", "l"], ["Tributos (%)", "t"]] as const).map(([label, key]) => (
            <label key={key} style={css.label}>
              {label}
              <input style={css.input} type="number" step="0.1"
                value={form[key]} onChange={(e) => setForm(f => ({ ...f, [key]: e.target.value }))} />
            </label>
          ))}
        </div>
        <button style={css.btn()} onClick={calc}>Calcular BDI</button>
      </div>
      {result && (
        <div style={css.card}>
          <div style={{ fontSize: 32, fontWeight: 700, color: "#818cf8", marginBottom: 8 }}>{result.bdi}%</div>
          <div style={{ fontSize: 14, color: result.status === "Dentro" ? "#22c55e" : "#fbbf24" }}>
            {result.status} da faixa TCU ({result.faixa_tcu})
          </div>
          <div style={{ fontSize: 11, color: "#6b7280", marginTop: 10, fontFamily: "monospace" }}>{result.formula}</div>
        </div>
      )}
    </div>
  );
}

// ── Page: Validar (store - alertas ja calculados) ───────────────────────────

function PageValidar() {
  const trechos = useProjectStore((s) => s.trechos);

  if (!trechos.length) {
    return <div><h2 style={css.h2}>Validacao ABNT NBR 9649</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }

  const comAlertas = trechos.filter(t => t.alertasHidraulicos.length > 0 || !t.okGeral);
  const okCount = trechos.filter(t => t.okGeral).length;

  return (
    <div>
      <h2 style={css.h2}>Validacao ABNT NBR 9649</h2>
      <div style={css.card}>
        <div style={css.row}>
          <Stat label="Total" value={trechos.length} />
          <Stat label="OK" value={okCount} />
          <Stat label="Com alertas" value={comAlertas.length} />
        </div>
      </div>
      {comAlertas.slice(0, 50).map((t) => (
        <div key={t.id} style={{ ...css.card, padding: "12px 16px" }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#c7d2fe", marginBottom: 6 }}>
            {t.pvInicio} {"->"} {t.pvFim} ({t.comprimento_m}m, DN{t.dn_mm})
          </div>
          {t.alertasHidraulicos.map((a, j) => (
            <div key={j} style={{ fontSize: 12, color: "#f87171" }}>{a}</div>
          ))}
          {t.okGeral && <div style={{ fontSize: 12, color: "#22c55e" }}>OK</div>}
        </div>
      ))}
    </div>
  );
}

// ── Page: Cronograma (store) ────────────────────────────────────────────────

function PageCronograma() {
  const trechos = useProjectStore((s) => s.trechos);
  const semanas = useProjectStore((s) => s.semanas);

  if (!trechos.length) {
    return <div><h2 style={css.h2}>Cronograma de Obra</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }

  return (
    <div>
      <h2 style={css.h2}>Cronograma de Obra ({semanas.length} semanas)</h2>
      <div style={{ ...css.card, overflowX: "auto" }}>
        <table style={css.table}>
          <thead>
            <tr>
              {["Trecho", "Equipe", "Inicio", "Fim", "Dur (dias)", "Semana"].map(h => (
                <th key={h} style={css.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trechos.slice(0, 50).map((t, i) => (
              <tr key={t.id} style={{ background: i % 2 ? "#12121e" : "transparent" }}>
                <td style={css.td}>{t.pvInicio}-{t.pvFim}</td>
                <td style={css.td}>{t.equipe}</td>
                <td style={css.td}>{t.dataInicioPlan}</td>
                <td style={css.td}>{t.dataFimPlan}</td>
                <td style={css.td}>{t.duracaoDias}</td>
                <td style={css.td}>{t.semanaExecucao}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Page: Materiais (store) ─────────────────────────────────────────────────

function PageMateriais() {
  const materiais = useProjectStore((s) => s.materiais);
  if (!materiais.length) {
    return <div><h2 style={css.h2}>Materiais</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }
  const total = materiais.reduce((s, m) => s + m.totalComBDI, 0);
  return (
    <div>
      <h2 style={css.h2}>Lista de Materiais</h2>
      <Stat label="Total Materiais c/ BDI" value={`R$ ${total.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`} />
      <div style={{ ...css.card, marginTop: 16, overflowX: "auto" }}>
        <table style={css.table}>
          <thead><tr>
            {["Codigo", "Descricao", "Un", "Qtd", "Unit (R$)", "Total c/ BDI"].map(h => <th key={h} style={css.th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {materiais.map((m) => (
              <tr key={m.codigo}>
                <td style={css.td}>{m.codigo}</td>
                <td style={css.td}>{m.descricao}</td>
                <td style={css.td}>{m.unidade}</td>
                <td style={css.td}>{m.qtdTotal.toLocaleString("pt-BR")}</td>
                <td style={css.td}>{m.custoUnit.toFixed(2)}</td>
                <td style={{ ...css.td, fontWeight: 600 }}>{m.totalComBDI.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Page: Medicao (store) ───────────────────────────────────────────────────

function PageMedicao() {
  const trechos = useProjectStore((s) => s.trechos);
  const medicaoContratual = useProjectStore((s) => s.medicaoContratual);
  if (!trechos.length) {
    return <div><h2 style={css.h2}>Medicao Mensal</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }
  return (
    <div>
      <h2 style={css.h2}>Medicao Contratual</h2>
      <div style={{ ...css.card, overflowX: "auto" }}>
        <table style={css.table}>
          <thead><tr>
            {["Item", "Descricao", "Un", "Qtd Total", "Preco Unit", "Total"].map(h => <th key={h} style={css.th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {medicaoContratual.map((mc) => (
              <tr key={mc.item}>
                <td style={css.td}>{mc.item}</td>
                <td style={css.td}>{mc.descricao}</td>
                <td style={css.td}>{mc.unidade}</td>
                <td style={css.td}>{mc.qtdTotal.toLocaleString("pt-BR")}</td>
                <td style={css.td}>{mc.precoUnit.toFixed(2)}</td>
                <td style={{ ...css.td, fontWeight: 600 }}>{mc.totalItem.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Page: LPS (store) ───────────────────────────────────────────────────────

function PageLPS() {
  const lps = useProjectStore((s) => s.lps);
  if (!lps.length) {
    return <div><h2 style={css.h2}>LPS (Planejado x Executado)</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }
  const porSemana = new Map<string, { plan: number; exec: number }>();
  for (const e of lps) {
    const curr = porSemana.get(e.semana) || { plan: 0, exec: 0 };
    curr.plan += e.metroPlanejado;
    curr.exec += e.metroExecutado;
    porSemana.set(e.semana, curr);
  }
  return (
    <div>
      <h2 style={css.h2}>LPS - Last Planner System</h2>
      <div style={{ ...css.card, overflowX: "auto" }}>
        <table style={css.table}>
          <thead><tr>
            {["Semana", "Planejado (m)", "Executado (m)", "PPC (%)"].map(h => <th key={h} style={css.th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {Array.from(porSemana.entries()).map(([sem, v]) => (
              <tr key={sem}>
                <td style={css.td}>{sem}</td>
                <td style={css.td}>{v.plan.toFixed(1)}</td>
                <td style={css.td}>{v.exec.toFixed(1)}</td>
                <td style={{ ...css.td, color: v.plan > 0 ? (v.exec / v.plan >= 0.8 ? "#22c55e" : "#f87171") : "#6b7280" }}>
                  {v.plan > 0 ? ((v.exec / v.plan) * 100).toFixed(0) : "--"}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Page: Nucleos (store) ───────────────────────────────────────────────────

function PageNucleos() {
  const nucleos = useProjectStore((s) => s.nucleos);
  const heatmap = useProjectStore((s) => s.heatmap);
  if (!nucleos.length) {
    return <div><h2 style={css.h2}>Nucleos</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados com nucleos para visualizar.</div></div></div>;
  }
  return (
    <div>
      <h2 style={css.h2}>Nucleos ({nucleos.length})</h2>
      <div style={{ ...css.row, marginBottom: 16 }}>
        {heatmap.map((h: any) => (
          <Stat key={h.nivel} label={h.nivel} value={`${h.nucleos} nucleos`} unit={`R$ ${((h.custo || 0) / 1e6).toFixed(1)}M`} />
        ))}
      </div>
      <div style={{ ...css.card, overflowX: "auto" }}>
        <table style={css.table}>
          <thead><tr>
            {["TAG", "Nome", "Lig", "Ext (m)", "Custo", "Dias", "Urgencia"].map(h => <th key={h} style={css.th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {nucleos.slice(0, 50).map((n) => (
              <tr key={n.tag}>
                <td style={css.td}>{n.tag}</td>
                <td style={css.td}>{n.nome}</td>
                <td style={css.td}>{n.ligTotal}</td>
                <td style={css.td}>{n.extTotal_m.toLocaleString("pt-BR")}</td>
                <td style={css.td}>R$ {n.custoTotal.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                <td style={css.td}>{n.diasNecessarios.toFixed(0)}</td>
                <td style={css.td}><span style={css.tag(n.corHeatmap)}>{n.urgencia}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Page: OS (store) ────────────────────────────────────────────────────────

function PageOS() {
  const ordensServico = useProjectStore((s) => s.ordensServico);
  if (!ordensServico.length) {
    return <div><h2 style={css.h2}>Ordens de Servico</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }
  return (
    <div>
      <h2 style={css.h2}>Ordens de Servico ({ordensServico.length})</h2>
      <div style={{ ...css.card, overflowX: "auto" }}>
        <table style={css.table}>
          <thead><tr>
            {["N OS", "Trecho", "Rua", "DN", "Ext (m)", "Custo", "Status", "Urgencia"].map(h => <th key={h} style={css.th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {ordensServico.slice(0, 50).map((os, i) => (
              <tr key={os.numero} style={{ background: i % 2 ? "#12121e" : "transparent" }}>
                <td style={css.td}>{os.numero}</td>
                <td style={css.td}>{os.pvMontante}-{os.pvJusante}</td>
                <td style={css.td}>{os.nomeRua}</td>
                <td style={css.td}>{os.dn}</td>
                <td style={css.td}>{os.extensao}</td>
                <td style={css.td}>R$ {os.custoTotal.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                <td style={css.td}>{os.status}</td>
                <td style={css.td}>{os.urgencia}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Page: Exportar (100% client-side) ───────────────────────────────────────

function PageExportar() {
  const trechos = useProjectStore((s) => s.trechos);
  const nucleos = useProjectStore((s) => s.nucleos);
  const resumo = useProjectStore((s) => s.resumo);
  const store = useProjectStore.getState();

  const exportCSVTrechos = () => {
    if (!trechos.length) return alert("Importe dados primeiro");
    downloadBlob(gerarCSVTrechos(trechos), "ConstruData_Trechos.csv");
  };

  const exportCSVNucleos = () => {
    if (!nucleos.length) return alert("Nenhum nucleo");
    downloadBlob(gerarCSVNucleos(nucleos), "ConstruData_Nucleos.csv");
  };

  const exportRelatorio = () => {
    if (!resumo) return alert("Importe dados primeiro");
    const md = gerarRelatorioMD(
      { trechos, nucleos, materiais: store.materiais, lps: store.lps, ordensServico: store.ordensServico, medicaoContratual: store.medicaoContratual, semanas: store.semanas, ganttFin: store.ganttFinanceiro, heatmap: store.heatmap, resumo },
      store.projeto
    );
    downloadBlob(md, "ConstruData_Relatorio.md", "text/markdown;charset=utf-8");
  };

  const exportExcel = async () => {
    if (!trechos.length) return alert("Importe dados primeiro");
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();

      // Aba Trechos
      const trechosData = trechos.map(t => ({
        ID: t.id, "PV Inicio": t.pvInicio, "PV Fim": t.pvFim, Rua: t.nomeRua,
        "Ext (m)": t.comprimento_m, DN: t.dn_mm, Material: t.material,
        "Prof Media (m)": t.profMedia_m, "Declividade": t.declividade,
        "Vel (m/s)": t.velocidadeManning, "TT (Pa)": t.tensaoTrativaPA,
        "y/D (%)": t.lamina_yd, Status: t.okGeral ? "OK" : "FALHA",
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(trechosData), "Trechos");

      // Aba Quantitativos
      const quantData = trechos.map(t => ({
        Trecho: `${t.pvInicio}-${t.pvFim}`, "Escav (m3)": t.escavacao_m3,
        "Reaterro (m3)": t.reaterro_m3, "Lastro (m3)": t.lastro_m3,
        "Asfalto (m2)": t.asfalto_m2, "PVs": t.numPVs,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(quantData), "Quantitativos");

      // Aba Orcamento
      const orcData = trechos.map(t => ({
        Trecho: `${t.pvInicio}-${t.pvFim}`, "Ext (m)": t.comprimento_m,
        Tubo: t.custoTubo, Escavacao: t.custoEscavacao, PV: t.custoPV,
        Pavim: t.custoPavimentacao, Subtotal: t.subtotalSemBDI,
        BDI: t.valorBDI, Total: t.totalComBDI,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(orcData), "Orcamento");

      // Aba Cronograma
      const cronoData = trechos.map(t => ({
        Trecho: `${t.pvInicio}-${t.pvFim}`, Equipe: t.equipe,
        Inicio: t.dataInicioPlan, Fim: t.dataFimPlan, Duracao: t.duracaoDias,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cronoData), "Cronograma");

      XLSX.writeFile(wb, "ConstruData_Completo.xlsx");
    } catch {
      alert("Erro ao gerar Excel. A biblioteca xlsx pode nao estar carregada.");
    }
  };

  return (
    <div>
      <h2 style={css.h2}>Exportar</h2>
      <div style={css.card}>
        <h3 style={css.h3}>Excel - Planilha completa</h3>
        <p style={{ fontSize: 13, color: "#9ca3af", marginBottom: 14 }}>
          Gera planilha com Trechos, Quantitativos, Orcamento e Cronograma.
        </p>
        <button style={css.btn()} onClick={exportExcel} disabled={!trechos.length}>Baixar Excel</button>
      </div>
      <div style={css.card}>
        <h3 style={css.h3}>CSV</h3>
        <div style={css.row}>
          <button style={css.btn()} onClick={exportCSVTrechos} disabled={!trechos.length}>CSV Trechos</button>
          <button style={css.btn("ghost")} onClick={exportCSVNucleos} disabled={!nucleos.length}>CSV Nucleos</button>
        </div>
      </div>
      <div style={css.card}>
        <h3 style={css.h3}>Relatorio Tecnico</h3>
        <button style={css.btn("ghost")} onClick={exportRelatorio} disabled={!resumo}>Baixar Relatorio (.md)</button>
      </div>
    </div>
  );
}

// ── Page: Premissas ─────────────────────────────────────────────────────────

function PagePremissas() {
  const premissas = useProjectStore((s) => s.premissas);
  const projeto = useProjectStore((s) => s.projeto);

  return (
    <div>
      <h2 style={css.h2}>Premissas e Configuracao</h2>
      <div style={css.card}>
        <h3 style={css.h3}>Dados do Projeto</h3>
        <div style={{ fontSize: 13, color: "#9ca3af", lineHeight: 2 }}>
          <div>Projeto: {projeto.nome}</div>
          <div>Contrato: {projeto.contrato}</div>
          <div>Engenheiro: {projeto.engenheiro}</div>
          <div>BDI: {projeto.bdiPercent}%</div>
          <div>Produtividade: {projeto.produtividade_m_dia} m/eq/dia</div>
          <div>Data inicio: {projeto.dataInicio}</div>
        </div>
      </div>
      <div style={{ ...css.card, overflowX: "auto" }}>
        <table style={css.table}>
          <thead><tr>
            {["Parametro", "Valor", "Unidade", "Norma", "Editavel"].map(h => <th key={h} style={css.th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {premissas.map((p, i) => (
              <tr key={i} style={{ background: i % 2 ? "#12121e" : "transparent" }}>
                <td style={css.td}>{p.parametro}</td>
                <td style={css.td}>{p.valor}</td>
                <td style={css.td}>{p.unidade}</td>
                <td style={css.td}>{p.norma}</td>
                <td style={css.td}>{p.editavel ? "Sim" : "Nao"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── App Principal ───────────────────────────────────────────────────────────

const TABS = [
  { id: "inicio", label: "🏠 Início" },
  { id: "upload", label: "Upload" },
  { id: "dashboard", label: "Dashboard" },
  { id: "trechos", label: "Trechos" },
  { id: "hidro", label: "Hidraulica" },
  { id: "quant", label: "Quantitativos" },
  { id: "orcamento", label: "Orcamento" },
  { id: "cronograma", label: "Cronograma" },
  { id: "materiais", label: "Materiais" },
  { id: "medicao", label: "Medicao" },
  { id: "lps", label: "LPS" },
  { id: "nucleos", label: "Nucleos" },
  { id: "os", label: "Ordens Servico" },
  { id: "bdi", label: "BDI" },
  { id: "validar", label: "Validar" },
  { id: "exportar", label: "Exportar" },
  { id: "premissas", label: "Premissas" },
];

export default function App() {
  const [tab, setTab] = useState("inicio");
  const resumo = useProjectStore((s) => s.resumo);

  return (
    <div className="flex flex-col min-h-screen bg-[#0f0f13] text-slate-200" style={{ fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } * { box-sizing: border-box }`}</style>

      {/* Header */}
      <header className="flex items-center gap-4 px-6 py-3 bg-[#1a1a2e] border-b border-[#2d2d4e]">
        <span className="text-xl font-bold text-indigo-400 tracking-tight">ConstruData</span>
        <span className="text-[11px] font-semibold bg-indigo-900 text-indigo-300 px-2 py-0.5 rounded-full">v16</span>
        <span className="text-xs text-gray-600">Engenharia Sanitária · SABESP Santos · Contrato 11481051</span>
        <div className="ml-auto flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${resumo ? "bg-green-500" : "bg-gray-600"}`} />
          <span className="text-xs text-gray-500">
            {resumo
              ? `${resumo.totalTrechos} trechos · R$ ${resumo.custoTotal.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`
              : "Sem dados"}
          </span>
        </div>
      </header>

      {/* Nav */}
      <nav className="flex gap-0.5 px-4 bg-[#16162a] border-b border-[#2d2d4e] overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-[13px] font-medium cursor-pointer border-none bg-transparent whitespace-nowrap transition-colors
              ${tab === t.id
                ? "text-indigo-400 border-b-2 border-indigo-400"
                : "text-gray-500 border-b-2 border-transparent hover:text-gray-300"
              }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* Content */}
      {tab === "inicio" ? (
        <HeroSection
          title="ConstruData BIM SABESP · v16"
          subtitle={{ regular: "Notas de Serviço automáticas ", gradient: "DXF → NS → IFC LOD 500" }}
          description="Lê projetos ProSaneamento, gera PDFs A4/A3, planilhas Excel, IFC, GeoPackage e relatório hidráulico. Contrato 11481051 — SABESP Santos."
          ctaText="Ir para Upload"
          ctaHref="#"
          onCtaClick={() => setTab("upload")}
          gridOptions={{ angle: 65, opacity: 0.35, cellSize: 50, lightLineColor: "#3730a3", darkLineColor: "#3730a3" }}
        />
      ) : (
        <main style={css.main}>
          {tab === "upload" && <PageUpload />}
          {tab === "dashboard" && <PageDashboard />}
          {tab === "trechos" && <PageTrechos />}
          {tab === "hidro" && <PageHidraulica />}
          {tab === "quant" && <PageQuant />}
          {tab === "orcamento" && <PageOrcamento />}
          {tab === "cronograma" && <PageCronograma />}
          {tab === "materiais" && <PageMateriais />}
          {tab === "medicao" && <PageMedicao />}
          {tab === "lps" && <PageLPS />}
          {tab === "nucleos" && <PageNucleos />}
          {tab === "os" && <PageOS />}
          {tab === "bdi" && <PageBDI />}
          {tab === "validar" && <PageValidar />}
          {tab === "exportar" && <PageExportar />}
          {tab === "premissas" && <PagePremissas />}
        </main>
      )}
    </div>
  );
}
