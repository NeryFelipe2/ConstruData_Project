import { useState, useEffect, useCallback } from "react";
import {
  apiUpload,
  apiHidraulica,
  apiQuantitativos,
  apiBDI,
  apiValidar,
  apiLogs,
  apiGerarExcel,
  apiCronograma,
  apiCalcularOS,
  apiExportarCSV,
  apiSaveTrechos,
  apiGetTrechos,
  apiGetConfig,
  apiSaveConfig,
  apiGerarOS,
  apiImportarCSVOS,
  type Trecho,
  type LogEntry,
  type ObraDados,
} from "./api";
import { useProjectStore } from "@/store";
import { RawImport } from "@/types/core";
import { parseCSV, parseUniversal } from "@/lib/parsers/universalParser";

// ── Estilos inline (sem dependência de CSS externo) ─────────────────────────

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
  logo: {
    fontSize: 20,
    fontWeight: 700,
    color: "#818cf8",
    letterSpacing: -0.5,
  },
  badge: {
    background: "#312e81",
    color: "#a5b4fc",
    fontSize: 11,
    padding: "2px 8px",
    borderRadius: 999,
    fontWeight: 600,
  },
  statusDot: (ok: boolean) => ({
    width: 8,
    height: 8,
    borderRadius: "50%",
    background: ok ? "#22c55e" : "#ef4444",
    marginLeft: "auto" as const,
  }),
  statusTxt: { fontSize: 12, color: "#6b7280", marginLeft: 6 },
  nav: {
    background: "#16162a",
    borderBottom: "1px solid #2d2d4e",
    display: "flex",
    gap: 2,
    padding: "0 16px",
    overflowX: "auto" as const,
  },
  navBtn: (active: boolean) => ({
    padding: "10px 16px",
    fontSize: 13,
    fontWeight: 500,
    cursor: "pointer",
    border: "none",
    background: "transparent",
    color: active ? "#818cf8" : "#9ca3af",
    borderBottom: active ? "2px solid #818cf8" : "2px solid transparent",
    whiteSpace: "nowrap" as const,
  }),
  main: {
    flex: 1,
    padding: 24,
    maxWidth: 1100,
    margin: "0 auto",
    width: "100%",
  },
  card: {
    background: "#1a1a2e",
    border: "1px solid #2d2d4e",
    borderRadius: 12,
    padding: 20,
    marginBottom: 16,
  },
  h2: { fontSize: 16, fontWeight: 600, color: "#c7d2fe", marginBottom: 16 },
  h3: { fontSize: 14, fontWeight: 600, color: "#a5b4fc", marginBottom: 10 },
  row: {
    display: "flex",
    gap: 12,
    flexWrap: "wrap" as const,
    marginBottom: 12,
  },
  label: {
    display: "flex",
    flexDirection: "column" as const,
    gap: 4,
    fontSize: 13,
    color: "#9ca3af",
    flex: "1 1 140px",
  },
  input: {
    background: "#0f0f1a",
    border: "1px solid #3730a3",
    borderRadius: 6,
    padding: "7px 10px",
    color: "#e2e8f0",
    fontSize: 13,
    outline: "none",
  },
  btn: (variant: "primary" | "ghost" | "danger" = "primary") => ({
    padding: "8px 18px",
    borderRadius: 8,
    border: "none",
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
    background:
      variant === "primary"
        ? "#4f46e5"
        : variant === "danger"
          ? "#7f1d1d"
          : "#1e1b4b",
    color:
      variant === "primary"
        ? "#fff"
        : variant === "danger"
          ? "#fca5a5"
          : "#a5b4fc",
  }),
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 12 },
  th: {
    background: "#1e1b4b",
    padding: "8px 10px",
    textAlign: "left" as const,
    color: "#a5b4fc",
    borderBottom: "1px solid #3730a3",
  },
  td: {
    padding: "7px 10px",
    borderBottom: "1px solid #1e1b4b",
    color: "#d1d5db",
  },
  tag: (c: string) => ({
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 600,
    background: c,
    color: "#fff",
  }),
  log: {
    fontFamily: "monospace",
    fontSize: 11,
    color: "#6b7280",
    lineHeight: 1.6,
  },
  logLine: (nivel: string) => ({
    color:
      nivel === "ERROR" ? "#f87171" : nivel === "WARN" ? "#fbbf24" : "#6b7280",
  }),
  dropzone: {
    border: "2px dashed #3730a3",
    borderRadius: 12,
    padding: "40px 20px",
    textAlign: "center" as const,
    cursor: "pointer",
    color: "#6b7280",
    transition: "all .2s",
  },
  ok: { color: "#22c55e" },
  err: { color: "#f87171" },
  warn: { color: "#fbbf24" },
  grid2: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 },
  pre: {
    background: "#0a0a14",
    border: "1px solid #1e1b4b",
    borderRadius: 8,
    padding: 14,
    fontSize: 12,
    fontFamily: "monospace",
    color: "#a5b4fc",
    overflowX: "auto" as const,
    whiteSpace: "pre-wrap" as const,
  },
  iframeWrap: {
    background: "#0a0a14",
    border: "1px solid #2d2d4e",
    borderRadius: 12,
    overflow: "hidden",
    minHeight: 760,
  },
  iframe: {
    width: "100%",
    height: "78vh",
    minHeight: 760,
    border: "none",
    background: "#05070d",
  },
};

// ── Componentes auxiliares ───────────────────────────────────────────────────

function Spinner() {
  return (
    <span
      style={{
        display: "inline-block",
        width: 14,
        height: 14,
        border: "2px solid #4f46e5",
        borderTopColor: "transparent",
        borderRadius: "50%",
        animation: "spin 0.7s linear infinite",
        marginRight: 8,
      }}
    />
  );
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div
      style={{
        background: "#0f0f1a",
        borderRadius: 10,
        padding: "14px 16px",
        flex: "1 1 120px",
      }}
    >
      <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontSize: 20, fontWeight: 700, color: "#818cf8" }}>
        {value}
        <span style={{ fontSize: 12, color: "#4b5563", marginLeft: 4 }}>
          {unit}
        </span>
      </div>
    </div>
  );
}

// ── Páginas ──────────────────────────────────────────────────────────────────

function PageUpload({ onTrechos }: { onTrechos: (t: Trecho[]) => void }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string>("");
  const [drag, setDrag] = useState(false);
  const importarArquivo = useProjectStore((s) => s.importarArquivo);
  const storeResumo = useProjectStore((s) => s.resumo);
  const storeErros = useProjectStore((s) => s.erros);
  const etapaPipeline = useProjectStore((s) => s.etapaPipeline);

  const handle = useCallback(
    async (file: File) => {
      setLoading(true);
      setResult("");
      const ext = file.name.split(".").pop()?.toLowerCase() || "";

      // CSV/XLSX: parse local (client-side pipeline)
      if (ext === "csv" || ext === "xlsx" || ext === "xls") {
        try {
          if (ext === "csv") {
            const text = await file.text();
            importarArquivo(text, file.name);
          } else {
            const buf = await file.arrayBuffer();
            importarArquivo(buf, file.name);
          }
          setResult(`Pipeline local: arquivo ${file.name} processado client-side`);
        } catch (e: any) {
          setResult(`Erro parser local: ${e.message}`);
        } finally {
          setLoading(false);
        }
        return;
      }

      // DXF: envia ao backend (parser XDATA + ACIS superior)
      try {
        const r = await apiUpload(file);
        if (r.ok && Array.isArray(r.trechos) && r.trechos.length > 0) {
          onTrechos(r.trechos);
          setResult(
            `${r.fonte}: ${r.tubos} trechos importados${
              typeof r.extensao_total === "number"
                ? ` | ${r.extensao_total} m`
                : ""
            }${typeof r.pvs === "number" ? ` | ${r.pvs} PVs` : ""}.`,
          );
        } else if (r.ok) {
          setResult(
            `${r.fonte || "DXF"} nao gerou trechos importaveis.`,
          );
        } else {
          setResult(`Erro: ${(r as any).erro}`);
        }
      } catch (e: any) {
        setResult(`${e.message}`);
      } finally {
        setLoading(false);
      }
    },
    [onTrechos, importarArquivo],
  );

  return (
    <div>
      <h2 style={css.h2}>📥 Upload de Arquivo</h2>
      <div style={css.card}>
        <div
          style={{
            ...css.dropzone,
            borderColor: drag ? "#818cf8" : "#3730a3",
            background: drag ? "#1e1b4b" : "transparent",
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files[0];
            if (f) handle(f);
          }}
          onClick={() => {
            const i = document.createElement("input");
            i.type = "file";
            i.accept = ".dxf,.csv,.xlsx,.xls";
            i.onchange = () => i.files?.[0] && handle(i.files[0]);
            i.click();
          }}
        >
          {loading ? (
            <>
              <Spinner />
              Processando...
            </>
          ) : (
            <>
              <div style={{ fontSize: 32, marginBottom: 8 }}>📂</div>
              <div style={{ fontSize: 14, color: "#9ca3af" }}>
                Arraste ou clique para enviar
              </div>
              <div style={{ fontSize: 12, color: "#4b5563", marginTop: 6 }}>
                Suporta: DXF · CSV · XLSX
              </div>
            </>
          )}
        </div>
        {result && (
          <div
            style={{
              marginTop: 14,
              padding: "10px 14px",
              background: "#0f0f1a",
              borderRadius: 8,
              fontSize: 13,
              color: result.startsWith("✅") ? "#22c55e" : "#f87171",
            }}
          >
            {result}
          </div>
        )}
      </div>
      <div style={css.card}>
        <h3 style={css.h3}>Formatos aceitos</h3>
        <div style={{ fontSize: 13, color: "#9ca3af", lineHeight: 2 }}>
          <div>
            <strong style={{ color: "#a5b4fc" }}>DXF</strong> — Exportado do
            Civil 3D / ProSaneamento (XDATA PH_DATTUB / PH_DATIDN)
          </div>
          <div>
            <strong style={{ color: "#a5b4fc" }}>CSV</strong> —
            REDE_EXTRAIDO.csv com colunas: montante, jusante, extensao, dn,
            declividade...
          </div>
          <div>
            <strong style={{ color: "#a5b4fc" }}>XLSX</strong> — Planilha com
            header nas primeiras 10 linhas
          </div>
        </div>
      </div>
    </div>
  );
}

function PageTrechos({ trechos }: { trechos: Trecho[] }) {
  return (
    <div>
      <h2 style={css.h2}>📋 Trechos ({trechos.length})</h2>
      {trechos.length === 0 ? (
        <div
          style={{
            ...css.card,
            color: "#6b7280",
            textAlign: "center",
            padding: 40,
          }}
        >
          Nenhum trecho carregado. Use a aba Upload.
        </div>
      ) : (
        <div style={{ ...css.card, padding: 0, overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
            <table style={css.table}>
              <thead>
                <tr>
                  {[
                    "Montante",
                    "Jusante",
                    "Ext (m)",
                    "DN",
                    "Decl (‰)",
                    "Prof (m)",
                    "Material",
                  ].map((h) => (
                    <th key={h} style={css.th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {trechos.slice(0, 200).map((t, i) => (
                  <tr
                    key={i}
                    style={{ background: i % 2 ? "#12121e" : "transparent" }}
                  >
                    <td style={css.td}>{t.montante}</td>
                    <td style={css.td}>{t.jusante}</td>
                    <td style={css.td}>{Number(t.extensao).toFixed(1)}</td>
                    <td style={css.td}>{t.dn}</td>
                    <td style={css.td}>
                      {t.declividade
                        ? (Number(t.declividade) * 1000).toFixed(1)
                        : "—"}
                    </td>
                    <td style={css.td}>
                      {t.profundidade ? Number(t.profundidade).toFixed(2) : "—"}
                    </td>
                    <td style={css.td}>{String(t.material || "PVC")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {trechos.length > 200 && (
            <div
              style={{ padding: "8px 14px", fontSize: 12, color: "#6b7280" }}
            >
              Mostrando 200 de {trechos.length} trechos
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PageHidraulica() {
  const [form, setForm] = useState({
    dn: "200",
    declividade: "5",
    n: "0.013",
    q: "0",
  });
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const calc = async () => {
    setLoading(true);
    try {
      const r = await apiHidraulica(
        +form.dn,
        +form.declividade,
        +form.n,
        +form.q,
      );
      setResult(r);
    } catch (e: any) {
      setResult({ erro: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 style={css.h2}>🌊 Hidráulica · Manning + NBR 9649</h2>
      <div style={css.card}>
        <div style={css.row}>
          {[
            ["DN (mm)", "dn"],
            ["Declividade (‰)", "declividade"],
            ["Manning n", "n"],
            ["Q afluente (L/s)", "q"],
          ].map(([label, key]) => (
            <label key={key} style={css.label}>
              {label}
              <input
                style={css.input}
                type="number"
                step="any"
                value={form[key as keyof typeof form]}
                onChange={(e) =>
                  setForm((f) => ({ ...f, [key]: e.target.value }))
                }
              />
            </label>
          ))}
        </div>
        <button style={css.btn()} onClick={calc} disabled={loading}>
          {loading ? <Spinner /> : null}Calcular
        </button>
      </div>
      {result && (
        <div style={css.card}>
          {result.erro ? (
            <div style={css.err}>❌ {result.erro}</div>
          ) : (
            <>
              <div style={{ ...css.row, gap: 10 }}>
                <Stat
                  label="Q plena"
                  value={result.qf?.toFixed(2)}
                  unit="L/s"
                />
                <Stat
                  label="Velocidade"
                  value={result.vel?.toFixed(3)}
                  unit="m/s"
                />
                <Stat
                  label="Tensão trativa"
                  value={result.tt?.toFixed(3)}
                  unit="Pa"
                />
                <Stat
                  label="Lâmina Y/D"
                  value={(result.yd * 100)?.toFixed(1)}
                  unit="%"
                />
              </div>
              <div style={css.row}>
                <div style={{ fontSize: 13 }}>
                  Velocidade:{" "}
                  <span style={result.ok_vel ? css.ok : css.err}>
                    {result.ok_vel
                      ? "✅ OK (≥ 0.6 m/s)"
                      : "❌ Abaixo do mínimo"}
                  </span>
                </div>
                <div style={{ fontSize: 13 }}>
                  Tensão trativa:{" "}
                  <span style={result.ok_tau ? css.ok : css.err}>
                    {result.ok_tau ? "✅ OK (≥ 1.0 Pa)" : "❌ Abaixo do mínimo"}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PageQuant({ trechos }: { trechos: Trecho[] }) {
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const calc = async () => {
    if (!trechos.length) return alert("Carregue trechos primeiro (aba Upload)");
    setLoading(true);
    try {
      setResult(await apiQuantitativos(trechos));
    } catch (e: any) {
      setResult({ erro: e.message });
    } finally {
      setLoading(false);
    }
  };

  const totais = result?.results?.reduce((acc: any, r: any) => {
    acc.escavacao = (acc.escavacao || 0) + (r.escavacao || 0);
    acc.reaterro = (acc.reaterro || 0) + (r.reaterro || 0);
    acc.lastro = (acc.lastro || 0) + (r.lastro || 0);
    acc.envoltorio = (acc.envoltorio || 0) + (r.envoltorio || 0);
    acc.asfalto = (acc.asfalto || 0) + (r.asfalto || 0);
    acc.passeio = (acc.passeio || 0) + (r.passeio || 0);
    acc.custoBDI = (acc.custoBDI || 0) + (r.custoBDI || 0);
    return acc;
  }, {});

  return (
    <div>
      <h2 style={css.h2}>📐 Quantitativos de Escavação</h2>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: "#9ca3af", marginBottom: 12 }}>
          {trechos.length} trechos carregados
        </div>
        <button
          style={css.btn()}
          onClick={calc}
          disabled={loading || !trechos.length}
        >
          {loading ? <Spinner /> : null}Calcular Quantitativos
        </button>
      </div>
      {result?.erro && (
        <div style={{ ...css.card, color: "#f87171" }}>❌ {result.erro}</div>
      )}
      {totais && (
        <div style={css.card}>
          <h3 style={css.h3}>Totais da Obra</h3>
          <div style={css.row}>
            <Stat
              label="Escavação"
              value={(totais.escavacao || 0).toFixed(0)}
              unit="m³"
            />
            <Stat
              label="Reaterro"
              value={(totais.reaterro || 0).toFixed(0)}
              unit="m³"
            />
            <Stat
              label="Areia/Lastro"
              value={(totais.lastro || 0).toFixed(0)}
              unit="m³"
            />
            <Stat
              label="Envoltório"
              value={(totais.envoltorio || 0).toFixed(0)}
              unit="m³"
            />
            <Stat
              label="Asfalto"
              value={(totais.asfalto || 0).toFixed(0)}
              unit="m²"
            />
            <Stat
              label="Total c/BDI"
              value={"R$ " + ((totais.custoBDI || 0) / 1000).toFixed(0) + "k"}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PageBDI() {
  const [form, setForm] = useState({
    ac: "8.0",
    sg: "0.7",
    ri: "2.0",
    df: "1.5",
    l: "10.0",
    t: "3.5",
  });
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const calc = async () => {
    setLoading(true);
    try {
      setResult(
        await apiBDI(
          Object.fromEntries(Object.entries(form).map(([k, v]) => [k, +v])),
        ),
      );
    } catch (e: any) {
      setResult({ erro: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 style={css.h2}>💰 BDI · TCU Acórdão 2622/2013</h2>
      <div style={css.card}>
        <div style={css.row}>
          {[
            ["Adm. Central (%)", "ac"],
            ["Seguros/Garantias (%)", "sg"],
            ["Risco (%)", "ri"],
            ["Desp. Financeiras (%)", "df"],
            ["Lucro (%)", "l"],
            ["Tributos (%)", "t"],
          ].map(([label, key]) => (
            <label key={key} style={css.label}>
              {label}
              <input
                style={css.input}
                type="number"
                step="0.1"
                value={form[key as keyof typeof form]}
                onChange={(e) =>
                  setForm((f) => ({ ...f, [key]: e.target.value }))
                }
              />
            </label>
          ))}
        </div>
        <button style={css.btn()} onClick={calc} disabled={loading}>
          {loading ? <Spinner /> : null}Calcular BDI
        </button>
      </div>
      {result && (
        <div style={css.card}>
          {result.erro ? (
            <div style={css.err}>❌ {result.erro}</div>
          ) : (
            <>
              <div
                style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: "#818cf8",
                  marginBottom: 8,
                }}
              >
                {result.bdi}%
              </div>
              <div
                style={{
                  fontSize: 14,
                  color: result.status?.includes("dentro")
                    ? "#22c55e"
                    : "#fbbf24",
                }}
              >
                {result.status} da faixa TCU ({result.faixa_tcu})
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: "#6b7280",
                  marginTop: 10,
                  fontFamily: "monospace",
                }}
              >
                {result.formula}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PageValidar({ trechos }: { trechos: Trecho[] }) {
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const validar = async () => {
    if (!trechos.length) return alert("Carregue trechos primeiro");
    setLoading(true);
    try {
      setResult(await apiValidar(trechos));
    } catch (e: any) {
      setResult({ erro: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 style={css.h2}>✅ Validação ABNT NBR 9649</h2>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: "#9ca3af", marginBottom: 12 }}>
          {trechos.length} trechos para validar
        </div>
        <button
          style={css.btn()}
          onClick={validar}
          disabled={loading || !trechos.length}
        >
          {loading ? <Spinner /> : null}Validar Trechos
        </button>
      </div>
      {result?.erro && (
        <div style={{ ...css.card, color: "#f87171" }}>❌ {result.erro}</div>
      )}
      {result?.resultados && (
        <>
          <div style={css.card}>
            <div style={css.row}>
              <Stat label="Total" value={result.resultados.length} />
              <Stat label="Erros" value={result.nErros} />
              <Stat label="Avisos" value={result.nAvisos} />
              <Stat
                label="OK"
                value={result.resultados.length - result.nErros}
              />
            </div>
          </div>
          {result.resultados
            .filter((r: any) => r.erros.length || r.avisos.length)
            .slice(0, 50)
            .map((r: any, i: number) => (
              <div key={i} style={{ ...css.card, padding: "12px 16px" }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: "#c7d2fe",
                    marginBottom: 6,
                  }}
                >
                  {r.montante} → {r.jusante}
                </div>
                {r.erros.map((e: string, j: number) => (
                  <div key={j} style={{ fontSize: 12, color: "#f87171" }}>
                    ❌ {e}
                  </div>
                ))}
                {r.avisos.map((a: string, j: number) => (
                  <div key={j} style={{ fontSize: 12, color: "#fbbf24" }}>
                    ⚠ {a}
                  </div>
                ))}
              </div>
            ))}
        </>
      )}
    </div>
  );
}

// ── Página cronograma ─────────────────────────────────────────────────────
function PageCronograma({ trechos }: { trechos: Trecho[] }) {
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const calc = async () => {
    if (!trechos.length) return alert("Carregue trechos primeiro");
    setLoading(true);
    try {
      setResult(await apiCronograma(trechos));
    } catch (e: any) {
      setResult({ erro: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 style={css.h2}>📅 Cronograma de Obra</h2>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: "#9ca3af", marginBottom: 12 }}>
          {trechos.length} trechos carregados
        </div>
        <button
          style={css.btn()}
          onClick={calc}
          disabled={loading || !trechos.length}
        >
          {loading ? <Spinner /> : null}Calcular Cronograma
        </button>
      </div>
      {result?.erro && (
        <div style={{ ...css.card, color: "#f87171" }}>❌ {result.erro}</div>
      )}
      {result?.trechos && (
        <div style={{ ...css.card, overflowX: "auto" }}>
          <table style={css.table}>
            <thead>
              <tr>
                {["Montante", "Jusante", "Início", "Fim", "Dur (dias)"].map(
                  (h) => (
                    <th key={h} style={css.th}>
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {result.trechos.map((t: any, i: number) => (
                <tr
                  key={i}
                  style={{ background: i % 2 ? "#12121e" : "transparent" }}
                >
                  <td style={css.td}>{t.montante}</td>
                  <td style={css.td}>{t.jusante}</td>
                  <td style={css.td}>{t.dataInicio}</td>
                  <td style={css.td}>{t.dataFim}</td>
                  <td style={css.td}>{t.durDias}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function PageExportar({ trechos }: { trechos: Trecho[] }) {
  const [loading, setLoading] = useState("");
  const [msg, setMsg] = useState("");
  const [osLoading, setOsLoading] = useState(false);
  const [osMsg, setOsMsg] = useState("");
  const [obraDados, setObraDados] = useState<ObraDados>({
    nome: "SABESP — Rede de Esgoto",
    contrato: "CT-001/2025",
    engenheiro: "Felipe Nery",
  });

  const excel = async () => {
    if (!trechos.length) return alert("Carregue trechos primeiro");
    setLoading("excel");
    setMsg("");
    try {
      await apiGerarExcel(trechos);
      setMsg("✅ Excel gerado e baixado!");
    } catch (e: any) {
      setMsg(`❌ ${e.message}`);
    } finally {
      setLoading("");
    }
  };

  const gerarOS = async () => {
    if (!trechos.length) return alert("Carregue trechos primeiro");
    setOsLoading(true);
    setOsMsg("");
    try {
      const result = await apiGerarOS(trechos, obraDados, "OSE-SANEPAR");
      setOsMsg(
        `✅ OS gerada: ${result.total_os} OS, ${result.extensao_total_m.toFixed(1)} m`,
      );
      // Download automático após 500ms
      setTimeout(() => {
        window.open(`/api/download_os/${result.excel_filename}`, "_blank");
      }, 500);
    } catch (e: any) {
      setOsMsg(`❌ ${e.message}`);
    } finally {
      setOsLoading(false);
    }
  };

  const importarCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading("csv");
    try {
      const result = await apiImportarCSVOS(file);
      setMsg(`✅ CSV importado: ${result.total} trechos`);
      // Recarregar trechos do backend
      const novosTrechos = await apiGetTrechos();
      // Aqui poderia atualizar o estado de trechos do pai se necessário
    } catch (e: any) {
      setMsg(`❌ ${e.message}`);
    } finally {
      setLoading("");
      e.target.value = "";
    }
  };

  return (
    <div>
      <h2 style={css.h2}>📤 Exportar</h2>

      {/* Gerar OS - OSE-SANEPAR */}
      <div style={css.card}>
        <h3 style={{ ...css.h3, color: "#00d4aa" }}>
          📋 Gerar OS — OSE-SANEPAR
        </h3>
        <p style={{ fontSize: 13, color: "#9ca3af", marginBottom: 14 }}>
          Gera Ordens de Serviço no formato OSE-SANEPAR com perfil longitudinal,
          quantitativos, cronograma e memorial.
        </p>

        {/* Dados da Obra */}
        <div style={{ ...css.row, marginBottom: 12 }}>
          <input
            style={{ ...css.input, flex: 2 }}
            placeholder="Nome da Obra"
            value={obraDados.nome}
            onChange={(e) =>
              setObraDados({ ...obraDados, nome: e.target.value })
            }
          />
          <input
            style={{ ...css.input, flex: 1 }}
            placeholder="Contrato"
            value={obraDados.contrato}
            onChange={(e) =>
              setObraDados({ ...obraDados, contrato: e.target.value })
            }
          />
          <input
            style={{ ...css.input, flex: 1 }}
            placeholder="Engenheiro"
            value={obraDados.engenheiro}
            onChange={(e) =>
              setObraDados({ ...obraDados, engenheiro: e.target.value })
            }
          />
        </div>

        <div style={css.row}>
          <button
            style={css.btn()}
            onClick={gerarOS}
            disabled={osLoading || !trechos.length}
          >
            {osLoading ? <Spinner /> : null}📋 Gerar OS
          </button>

          <label
            style={{
              ...css.btn,
              opacity: loading === "csv" ? 0.5 : 1,
              cursor: "pointer",
            }}
          >
            {loading === "csv" ? <Spinner /> : "📁 Importar CSV"}
            <input
              type="file"
              accept=".csv"
              onChange={importarCSV}
              disabled={loading === "csv"}
              style={{ display: "none" }}
            />
          </label>
        </div>

        {osMsg && (
          <div
            style={{
              marginTop: 12,
              fontSize: 13,
              color: osMsg.startsWith("✅") ? "#22c55e" : "#f87171",
            }}
          >
            {osMsg}
          </div>
        )}
      </div>

      {/* Excel 10 abas */}
      <div style={css.card}>
        <h3 style={css.h3}>Excel — 10 abas</h3>
        <p style={{ fontSize: 13, color: "#9ca3af", marginBottom: 14 }}>
          Gera planilha com trechos, quantitativos, orçamento, cronograma e
          hidráulica.
        </p>
        <button
          style={css.btn()}
          onClick={excel}
          disabled={loading === "excel" || !trechos.length}
        >
          {loading === "excel" ? <Spinner /> : null}⬇ Baixar Excel
        </button>
        {msg && (
          <div
            style={{
              marginTop: 12,
              fontSize: 13,
              color: msg.startsWith("✅") ? "#22c55e" : "#f87171",
            }}
          >
            {msg}
          </div>
        )}
      </div>

      {/* CSV */}
      <div style={css.card}>
        <h3 style={css.h3}>CSV</h3>
        <p style={{ fontSize: 13, color: "#9ca3af", marginBottom: 14 }}>
          Exporta a lista de trechos em CSV delimitado por ponto e vírgula.
        </p>
        <button
          style={css.btn()}
          onClick={() => {
            if (!trechos.length) return alert("Carregue trechos primeiro");
            apiExportarCSV(trechos).catch((e: Error) => alert(e.message));
          }}
        >
          ⬇ Baixar CSV
        </button>
      </div>

      {/* Scripts AutoCAD / GIS */}
      <div style={css.card}>
        <h3 style={css.h3}>Scripts AutoCAD / GIS</h3>
        <div style={css.row}>
          <button
            style={css.btn("ghost")}
            onClick={() => window.open("/api/exportar_lisp", "_blank")}
          >
            ⬇ AutoLISP v5
          </button>
          <button
            style={css.btn("ghost")}
            onClick={() => window.open("/api/exportar_gms", "_blank")}
          >
            ⬇ Global Mapper Script
          </button>
        </div>
      </div>
    </div>
  );
}

function PageLogs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);

  useEffect(() => {
    const load = () =>
      apiLogs()
        .then((r) => setLogs(r.logs.slice().reverse()))
        .catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <h2 style={css.h2}>🖥 Logs do Backend</h2>
      <div style={{ ...css.card, maxHeight: 500, overflowY: "auto" }}>
        {logs.length === 0 ? (
          <div style={{ color: "#4b5563", fontSize: 13 }}>
            Nenhum log ainda.
          </div>
        ) : (
          logs.map((l, i) => (
            <div
              key={i}
              style={{ ...css.log, ...css.logLine(l.nivel), marginBottom: 2 }}
            >
              <span style={{ color: "#374151", marginRight: 8 }}>{l.ts}</span>
              <span style={{ marginRight: 8, fontWeight: 600 }}>
                [{l.nivel}]
              </span>
              {l.msg}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ── Página cálculo OS (usar JSON direto) ─────────────────────────────────
function PageConstruPlan() {
  const construPlanUrl = "/api/construplan";

  return (
    <div>
      <h2 style={css.h2}>ConstruPlan Integrado</h2>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: "#9ca3af", marginBottom: 14 }}>
          O arquivo <code>construplan_base.html</code> está sendo servido pelo
          backend. Para evitar o modo estático do embed, o acesso principal é
          aberto direto na rota completa do ConstruPlan.
        </div>
        <div style={css.row}>
          <button
            style={css.btn()}
            onClick={() => window.open(construPlanUrl, "_blank")}
          >
            Abrir ConstruPlan
          </button>
          <button
            style={css.btn("ghost")}
            onClick={() => (window.location.href = construPlanUrl)}
          >
            Abrir nesta aba
          </button>
        </div>
      </div>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: "#9ca3af", lineHeight: 1.8 }}>
          O preview embutido foi removido porque estava carregando sem
          interatividade no app principal.
        </div>
        <div style={{ fontSize: 13, color: "#9ca3af", lineHeight: 1.8 }}>
          Use <code>/api/construplan</code> em janela completa para DXF, OS,
          Hydro e navegação interna funcionarem normalmente.
        </div>
      </div>
    </div>
  );
}

function PageHydroNetwork() {
  const host = window.location.hostname || "127.0.0.1";
  const backendBaseUrl = `http://${host}:5001`;
  const syncQuery = `?sync=construdata&backend=${encodeURIComponent(backendBaseUrl)}`;
  const hydroUrl = `http://${host}:5180/hydronetwork-landing${syncQuery}`;
  const hydroTopografiaUrl = `${hydroUrl}&module=topografia`;
  const hydroPlanejamentoUrl = `${hydroUrl}&module=planejamento`;
  const hydroRdoUrl = `${hydroUrl}&module=rdo`;
  const hydroLpsUrl = `${hydroUrl}&module=lps`;

  return (
    <div>
      <h2 style={css.h2}>HydroNetwork Completo</h2>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: "#9ca3af", marginBottom: 14 }}>
          Modulo completo incorporado ao ConstruData v16. O launcher completo
          sobe o frontend principal na porta 5175, a API Flask na 5001 e o
          HydroNetwork vendorizado na 5180. Os atalhos abaixo já forçam a
          sincronização do DXF/trechos atuais para Topografia, Planejamento,
          RDO, LPS e Lean.
        </div>
        <div style={css.row}>
          <button
            style={css.btn()}
            onClick={() => window.open(hydroUrl, "_blank")}
          >
            Abrir Hydro sincronizado
          </button>
          <button
            style={css.btn("ghost")}
            onClick={() => window.open(hydroTopografiaUrl, "_blank")}
          >
            Abrir Topografia
          </button>
          <button
            style={css.btn("ghost")}
            onClick={() => window.open(hydroPlanejamentoUrl, "_blank")}
          >
            Abrir Planejamento
          </button>
          <button
            style={css.btn("ghost")}
            onClick={() => window.open(hydroRdoUrl, "_blank")}
          >
            Abrir RDO
          </button>
          <button
            style={css.btn("ghost")}
            onClick={() => window.open(hydroLpsUrl, "_blank")}
          >
            Abrir LPS / Lean
          </button>
          <button
            style={css.btn("ghost")}
            onClick={() => window.open("/api/logs", "_blank")}
          >
            Logs do backend
          </button>
          <button
            style={css.btn("ghost")}
            onClick={() => window.open("/api/hello", "_blank")}
          >
            Health check API
          </button>
        </div>
      </div>
      <div style={css.iframeWrap}>
        <iframe
          title="HydroNetwork Completo"
          src={hydroUrl}
          style={css.iframe}
        />
      </div>
    </div>
  );
}

function PageOS() {
  const [json, setJson] = useState<string>(
    '{\n  "mont": {\n    "qv": 2.5,\n    "di": 200,\n    "na": 0.010,\n    "i": 0.5,\n    "cc": "PVC"\n  },\n  "jus": {\n    "qv": 5.0,\n    "di": 250,\n    "na": 0.010,\n    "i": 0.4,\n    "cc": "PVC"\n  },\n  "cfg": {\n    "n": 0.013,\n    "y": 0.5,\n    "t_min": 0.5,\n    "t_max": 5.0\n  }\n}',
  );
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const calc = async () => {
    try {
      const data = JSON.parse(json);
      setLoading(true);
      setResult(await apiCalcularOS(data));
    } catch (e: any) {
      setResult({ erro: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 style={css.h2}>🧮 Cálculo OS SANEPAR</h2>
      <div style={css.card}>
        <textarea
          style={{
            width: "100%",
            height: 200,
            background: "#0f0f1a",
            color: "#e2e8f0",
            border: "1px solid #3730a3",
            borderRadius: 6,
            padding: 10,
          }}
          value={json}
          onChange={(e) => setJson(e.target.value)}
        />
        <button
          style={{ ...css.btn(), marginTop: 12 }}
          onClick={calc}
          disabled={loading}
        >
          {loading ? <Spinner /> : null}Calcular
        </button>
      </div>
      {result && (
        <div style={css.card}>
          {result.erro ? (
            <div style={css.err}>❌ {result.erro}</div>
          ) : (
            <pre style={css.pre}>{JSON.stringify(result, null, 2)}</pre>
          )}
        </div>
      )}
    </div>
  );
}

// ── App principal ────────────────────────────────────────────────────────────

const TABS = [
  { id: "upload", label: "📥 Upload" },
  { id: "trechos", label: "📋 Trechos" },
  { id: "hidro", label: "🌊 Hidráulica" },
  { id: "quant", label: "📐 Quantitativos" },
  { id: "cronograma", label: "📅 Cronograma" },
  { id: "os", label: "🧮 OS" },
  { id: "bdi", label: "💰 BDI" },
  { id: "validar", label: "✅ Validar" },
  { id: "exportar", label: "📤 Exportar" },
  { id: "logs", label: "🖥 Logs" },
];

const TABS_V16 = [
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
  { id: "os", label: "OS" },
  { id: "bdi", label: "BDI" },
  { id: "validar", label: "Validar" },
  { id: "construplan", label: "ConstruPlan" },
  { id: "hydronetwork", label: "HydroNetwork" },
  { id: "exportar", label: "Exportar" },
  { id: "logs", label: "Logs" },
];

export default function App() {
  const [tab, setTab] = useState("upload");
  const [trechos, setTrechos] = useState<Trecho[]>([]);
  const [backendOk, setBackendOk] = useState<boolean | null>(null);

  useEffect(() => {
    const check = () =>
      fetch("/api/sinapi")
        .then((r) => {
          setBackendOk(r.ok);
          return r.ok;
        })
        .catch(() => {
          setBackendOk(false);
          return false;
        });

    check().then((ok) => {
      if (ok) {
        apiGetTrechos()
          .then((t) => {
            if (t.length) setTrechos(t);
          })
          .catch(() => {});
      } else {
        setTimeout(
          () =>
            check().then((ok2) => {
              if (ok2)
                apiGetTrechos()
                  .then((t) => {
                    if (t.length) setTrechos(t);
                  })
                  .catch(() => {});
            }),
          3000,
        );
      }
    });
  }, []);

  // Bridge: alimenta o Zustand store quando trechos chegam do backend
  const importarRaw = useProjectStore((s) => s.importarRaw);
  const storeTrechos = useProjectStore((s) => s.trechos);
  const storeResumo = useProjectStore((s) => s.resumo);

  const handleTrechos = useCallback((t: Trecho[]) => {
    setTrechos(t);
    apiSaveTrechos(t).catch(() => {});

    // Alimentar o pipeline client-side com os dados do backend
    const raw: RawImport = {
      trechos: t.map((tr) => ({
        pvInicio: tr.montante || "",
        pvFim: tr.jusante || "",
        comprimento_m: tr.extensao || 0,
        dn_mm: tr.dn || 200,
        material: (tr as any).material || "PVC",
        profInicio_m: (tr as any).profundidade || 1.75,
        profFim_m: (tr as any).profundidade || 1.75,
        cotaTerrenoInicio: (tr as any).cotaTerrenoMontante || 0,
        cotaTerrenoFim: (tr as any).cotaTerrenoJusante || 0,
        cotaFundoInicio: (tr as any).cotaFundoMontante || 0,
        cotaFundoFim: (tr as any).cotaFundoJusante || 0,
        tipoPavimento: (tr as any).tipoPavimento || "CIMENTADO",
        nomeRua: (tr as any).nomeRua || "",
        coordX_inicio: (tr as any).coordX || 0,
        coordY_inicio: (tr as any).coordY || 0,
      })),
      nucleos: [],
      formato: "backend",
      arquivo: "upload",
    };
    importarRaw(raw);
    setTab("trechos");
  }, [importarRaw]);

  return (
    <div style={css.app}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } * { box-sizing: border-box }`}</style>

      <header style={css.header}>
        <span style={css.logo}>ConstruData</span>
        <span style={css.badge}>v16</span>
        <span style={{ fontSize: 12, color: "#4b5563" }}>
          Engenharia Sanitária · SABESP
        </span>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <div style={css.statusDot(backendOk === true)} />
          <span style={css.statusTxt}>
            {backendOk === null
              ? "Conectando..."
              : backendOk
                ? "Backend OK"
                : "Backend offline"}
          </span>
        </div>
      </header>

      <nav style={css.nav}>
        {TABS_V16.map((t) => (
          <button
            key={t.id}
            style={css.navBtn(tab === t.id)}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main style={css.main}>
        {backendOk === false && (
          <div
            style={{
              ...css.card,
              border: "1px solid #7f1d1d",
              background: "#1c0a0a",
              marginBottom: 20,
            }}
          >
            <div style={{ fontWeight: 600, color: "#fca5a5", marginBottom: 6 }}>
              ⚠ Backend não encontrado
            </div>
            <div style={{ fontSize: 13, color: "#9ca3af" }}>
              Inicie o backend com:{" "}
              <code
                style={{
                  background: "#0f0f1a",
                  padding: "2px 8px",
                  borderRadius: 4,
                  color: "#a5b4fc",
                }}
              >
                python construdata_backend.py
              </code>{" "}
              na porta 5001
            </div>
          </div>
        )}

        {tab === "upload" && <PageUpload onTrechos={handleTrechos} />}
        {tab === "dashboard" && <PageDashboard />}
        {tab === "trechos" && <PageTrechos trechos={trechos} />}
        {tab === "hidro" && <PageHidraulica />}
        {tab === "quant" && <PageQuant trechos={trechos} />}
        {tab === "orcamento" && <PageOrcamento />}
        {tab === "cronograma" && <PageCronograma trechos={trechos} />}
        {tab === "materiais" && <PageMateriais />}
        {tab === "medicao" && <PageMedicao />}
        {tab === "lps" && <PageLPS />}
        {tab === "nucleos" && <PageNucleos />}
        {tab === "os" && <PageOSV16 />}
        {tab === "bdi" && <PageBDI />}
        {tab === "validar" && <PageValidar trechos={trechos} />}
        {tab === "construplan" && <PageConstruPlan />}
        {tab === "hydronetwork" && <PageHydroNetwork />}
        {tab === "exportar" && <PageExportar trechos={trechos} />}
        {tab === "logs" && <PageLogs />}
      </main>
    </div>
  );
}

// ── Novas Páginas (Zustand store) ────────────────────────────────────────────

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
          {heatmap.map((h) => (
            <div key={h.nivel} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
              <span style={css.tag(h.nivel === "Critico" ? "#D50000" : h.nivel === "Alto" ? "#FF6D00" : h.nivel === "Medio" ? "#FFD600" : h.nivel === "Baixo" ? "#00C853" : "#AAAAAA")}>
                {h.nivel}
              </span>
              <span>{h.nucleos} nucleos | {h.ligacoes} lig</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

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
                <th style={css.th}>Trecho</th>
                <th style={css.th}>Ext (m)</th>
                <th style={css.th}>Tubo</th>
                <th style={css.th}>Escavacao</th>
                <th style={css.th}>PV</th>
                <th style={css.th}>Pavim</th>
                <th style={css.th}>Subtotal</th>
                <th style={css.th}>BDI</th>
                <th style={css.th}>Total</th>
              </tr>
            </thead>
            <tbody>
              {trechos.slice(0, 50).map((t) => (
                <tr key={t.id}>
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
      <div style={{ ...css.card, marginTop: 16 }}>
        <table style={css.table}>
          <thead>
            <tr>
              <th style={css.th}>Codigo</th>
              <th style={css.th}>Descricao</th>
              <th style={css.th}>Un</th>
              <th style={css.th}>Qtd</th>
              <th style={css.th}>Unit (R$)</th>
              <th style={css.th}>Total c/ BDI</th>
            </tr>
          </thead>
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

function PageMedicao() {
  const trechos = useProjectStore((s) => s.trechos);
  const medicaoContratual = useProjectStore((s) => s.medicaoContratual);

  if (!trechos.length) {
    return <div><h2 style={css.h2}>Medicao Mensal</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }

  return (
    <div>
      <h2 style={css.h2}>Medicao Contratual</h2>
      <div style={css.card}>
        <table style={css.table}>
          <thead>
            <tr>
              <th style={css.th}>Item</th>
              <th style={css.th}>Descricao</th>
              <th style={css.th}>Un</th>
              <th style={css.th}>Qtd Total</th>
              <th style={css.th}>Preco Unit</th>
              <th style={css.th}>Total</th>
            </tr>
          </thead>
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

function PageLPS() {
  const lps = useProjectStore((s) => s.lps);
  const semanas = useProjectStore((s) => s.semanas);

  if (!lps.length) {
    return <div><h2 style={css.h2}>LPS (Planejado x Executado)</h2><div style={css.card}><div style={{ color: "#6b7280" }}>Importe dados primeiro.</div></div></div>;
  }

  // PPC por semana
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
      <div style={css.card}>
        <table style={css.table}>
          <thead>
            <tr>
              <th style={css.th}>Semana</th>
              <th style={css.th}>Planejado (m)</th>
              <th style={css.th}>Executado (m)</th>
              <th style={css.th}>PPC (%)</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(porSemana.entries()).map(([sem, v]) => (
              <tr key={sem}>
                <td style={css.td}>{sem}</td>
                <td style={css.td}>{v.plan.toFixed(1)}</td>
                <td style={css.td}>{v.exec.toFixed(1)}</td>
                <td style={{ ...css.td, color: v.plan > 0 ? (v.exec / v.plan >= 0.8 ? "#22c55e" : "#f87171") : "#6b7280" }}>
                  {v.plan > 0 ? ((v.exec / v.plan) * 100).toFixed(0) : "—"}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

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
        {heatmap.map((h) => (
          <Stat key={h.nivel} label={h.nivel} value={`${h.nucleos} nucleos`} unit={`R$ ${(h.custo / 1e6).toFixed(1)}M`} />
        ))}
      </div>
      <div style={css.card}>
        <div style={{ overflowX: "auto" }}>
          <table style={css.table}>
            <thead>
              <tr>
                <th style={css.th}>TAG</th>
                <th style={css.th}>Nome</th>
                <th style={css.th}>Lig</th>
                <th style={css.th}>Ext (m)</th>
                <th style={css.th}>Custo</th>
                <th style={css.th}>Dias</th>
                <th style={css.th}>Urgencia</th>
              </tr>
            </thead>
            <tbody>
              {nucleos.slice(0, 50).map((n) => (
                <tr key={n.tag}>
                  <td style={css.td}>{n.tag}</td>
                  <td style={css.td}>{n.nome}</td>
                  <td style={css.td}>{n.ligTotal}</td>
                  <td style={css.td}>{n.extTotal_m.toLocaleString("pt-BR")}</td>
                  <td style={css.td}>R$ {n.custoTotal.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</td>
                  <td style={css.td}>{n.diasNecessarios.toFixed(0)}</td>
                  <td style={css.td}>
                    <span style={css.tag(n.corHeatmap)}>{n.urgencia}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function PageOSV16() {
  const [json, setJson] = useState<string>(
    '{\n  "mont": {\n    "nome": "PV-M",\n    "qv": 2.5,\n    "di": 200,\n    "na": 0.010,\n    "i": 0.5,\n    "cc": "PVC"\n  },\n  "jus": {\n    "nome": "PV-J",\n    "qv": 5.0,\n    "di": 250,\n    "na": 0.010,\n    "i": 0.4,\n    "cc": "PVC"\n  },\n  "cfg": {\n    "numOS": "OS-0001",\n    "extensao": 50,\n    "espacamento": 20,\n    "n": 0.013,\n    "y": 1.8,\n    "t_min": 0.5,\n    "t_max": 5.0\n  }\n}',
  );
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const calc = async () => {
    try {
      const data = JSON.parse(json);
      setLoading(true);
      setResult(await apiCalcularOS(data));
    } catch (e: any) {
      setResult({ erro: e.message });
    } finally {
      setLoading(false);
    }
  };

  const os = result?.result;
  const estacoes = Array.isArray(os?.estacoes) ? os.estacoes : [];
  const hidro = os?.hidro || {};

  const openLayout = () => {
    if (!os) return;
    const popup = window.open("", "_blank");
    if (!popup) return;

    const rows = estacoes
      .map(
        (e: any) => `
          <tr>
            <td>${e.nome ?? "-"}</td>
            <td>${e.isPV ? "PV" : "EST"}</td>
            <td>${Number(e.dA ?? 0).toFixed(1)}</td>
            <td>${Number(e.CT ?? 0).toFixed(3)}</td>
            <td>${Number(e.GI ?? 0).toFixed(3)}</td>
            <td>${Number(e.Ip ?? 0).toFixed(2)}</td>
            <td>${Number(e.vel ?? 0).toFixed(3)}</td>
            <td>${Number(e.tt ?? 0).toFixed(2)}</td>
            <td>${e.ok ? "OK" : "ALERTA"}</td>
          </tr>`,
      )
      .join("");

    popup.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${os.numOS || "OS SANEPAR"}</title>
  <style>
    body{font-family:Segoe UI,system-ui,sans-serif;background:#0f0f13;color:#e5e7eb;margin:0;padding:24px}
    .wrap{max-width:1200px;margin:0 auto}
    .hero,.card{background:#151528;border:1px solid #2d2d4e;border-radius:16px}
    .hero{padding:24px;margin-bottom:16px}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:16px 0}
    .stat{background:#0f0f1a;border-radius:12px;padding:14px}
    .label{font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.08em}
    .value{font-size:24px;font-weight:700;color:#a5b4fc;margin-top:6px}
    .badges{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
    .badge{padding:6px 10px;border-radius:999px;font-size:12px;font-weight:700;border:1px solid}
    .ok{color:#34d399;border-color:rgba(52,211,153,.35);background:rgba(5,150,105,.12)}
    .warn{color:#fbbf24;border-color:rgba(251,191,36,.35);background:rgba(217,119,6,.12)}
    .card{padding:0;overflow:hidden}
    table{width:100%;border-collapse:collapse}
    th,td{padding:10px 12px;border-bottom:1px solid #26263f;font-size:12px;text-align:left}
    th{background:#1b1b33;color:#a5b4fc}
    button{background:#4f46e5;color:#fff;border:none;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;margin-bottom:16px}
    @media print{button{display:none}body{padding:0}.hero,.card{border:none}}
  </style>
</head>
<body>
  <div class="wrap">
    <button onclick="window.print()">Imprimir</button>
    <div class="hero">
      <div style="font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:.12em">OS SANEPAR</div>
      <h1 style="margin:8px 0 4px;font-size:28px">${os.numOS || "OS-0001"}</h1>
      <div style="color:#cbd5e1">${os.pvMont || "-"} -> ${os.pvJus || "-"} · DN${os.dn || "-"} · ${os.mat || "-"}</div>
      <div class="grid">
        <div class="stat"><div class="label">Extensao</div><div class="value">${Number(os.extensao || 0).toFixed(1)} m</div></div>
        <div class="stat"><div class="label">Volume</div><div class="value">${Number(os.rv?.tot || 0).toFixed(1)} m3</div></div>
        <div class="stat"><div class="label">HR min</div><div class="value">${Number(hidro.hrMin || 0).toFixed(2)} m</div></div>
        <div class="stat"><div class="label">Vel max</div><div class="value">${Number(hidro.velMax || 0).toFixed(2)} m/s</div></div>
      </div>
      <div class="badges">
        <span class="badge ${hidro.hrOk ? "ok" : "warn"}">HR ${hidro.hrOk ? "OK" : "ALERTA"}</span>
        <span class="badge ${hidro.ttOk ? "ok" : "warn"}">Tensao ${hidro.ttOk ? "OK" : "ALERTA"}</span>
        <span class="badge ${hidro.vMinOk && hidro.vMaxOk ? "ok" : "warn"}">Velocidade ${hidro.vMinOk && hidro.vMaxOk ? "OK" : "ALERTA"}</span>
        <span class="badge ${hidro.iOk ? "ok" : "warn"}">Declividade ${hidro.iOk ? "OK" : "ALERTA"}</span>
      </div>
    </div>
    <div class="card">
      <table>
        <thead>
          <tr><th>Estacao</th><th>Tipo</th><th>Dist. (m)</th><th>CT</th><th>GI</th><th>I (permil)</th><th>Vel</th><th>TT</th><th>Status</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
</body>
</html>`);
    popup.document.close();
  };

  return (
    <div>
      <h2 style={css.h2}>OS SANEPAR</h2>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: "#9ca3af", marginBottom: 12 }}>
          O calculo agora usa o payload legado corretamente e mostra a OS em
          layout visual.
        </div>
        <textarea
          style={{
            width: "100%",
            height: 220,
            background: "#0f0f1a",
            color: "#e2e8f0",
            border: "1px solid #3730a3",
            borderRadius: 6,
            padding: 10,
          }}
          value={json}
          onChange={(e) => setJson(e.target.value)}
        />
        <div style={{ ...css.row, marginTop: 12, marginBottom: 0 }}>
          <button style={css.btn()} onClick={calc} disabled={loading}>
            {loading ? <Spinner /> : null}Calcular
          </button>
          {os ? (
            <button style={css.btn("ghost")} onClick={openLayout}>
              Abrir layout OS
            </button>
          ) : null}
        </div>
      </div>
      {result ? (
        result.erro ? (
          <div style={{ ...css.card, color: "#f87171" }}>
            Erro: {result.erro}
          </div>
        ) : (
          <>
            <div style={css.card}>
              <div style={css.row}>
                <Stat label="OS" value={os?.numOS || "OS-0001"} />
                <Stat label="Montante" value={os?.pvMont || "-"} />
                <Stat label="Jusante" value={os?.pvJus || "-"} />
                <Stat label="DN" value={os?.dn || 0} unit="mm" />
              </div>
              <div style={css.row}>
                <Stat
                  label="Extensao"
                  value={Number(os?.extensao || 0).toFixed(1)}
                  unit="m"
                />
                <Stat
                  label="Volume"
                  value={Number(os?.rv?.tot || 0).toFixed(1)}
                  unit="m3"
                />
                <Stat
                  label="HR min"
                  value={Number(hidro.hrMin || 0).toFixed(2)}
                  unit="m"
                />
                <Stat
                  label="Q projeto"
                  value={Number(hidro.q || 0).toFixed(2)}
                  unit="L/s"
                />
              </div>
              <div style={{ ...css.row, marginBottom: 0 }}>
                <span style={css.tag(hidro.hrOk ? "#065f46" : "#92400e")}>
                  HR {hidro.hrOk ? "OK" : "ALERTA"}
                </span>
                <span style={css.tag(hidro.ttOk ? "#065f46" : "#92400e")}>
                  Tensao {hidro.ttOk ? "OK" : "ALERTA"}
                </span>
                <span
                  style={css.tag(
                    hidro.vMinOk && hidro.vMaxOk ? "#065f46" : "#92400e",
                  )}
                >
                  Velocidade {hidro.vMinOk && hidro.vMaxOk ? "OK" : "ALERTA"}
                </span>
                <span style={css.tag(hidro.iOk ? "#065f46" : "#92400e")}>
                  Declividade {hidro.iOk ? "OK" : "ALERTA"}
                </span>
              </div>
            </div>
            <div style={{ ...css.card, padding: 0, overflow: "hidden" }}>
              <div style={{ overflowX: "auto" }}>
                <table style={css.table}>
                  <thead>
                    <tr>
                      <th style={css.th}>Estacao</th>
                      <th style={css.th}>Tipo</th>
                      <th style={css.th}>Dist. (m)</th>
                      <th style={css.th}>CT</th>
                      <th style={css.th}>GI</th>
                      <th style={css.th}>I (permil)</th>
                      <th style={css.th}>Vel</th>
                      <th style={css.th}>TT</th>
                      <th style={css.th}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {estacoes.map((e: any, index: number) => (
                      <tr key={`${e.nome ?? "est"}-${index}`}>
                        <td style={css.td}>{e.nome ?? "-"}</td>
                        <td style={css.td}>{e.isPV ? "PV" : "EST"}</td>
                        <td style={css.td}>{Number(e.dA ?? 0).toFixed(1)}</td>
                        <td style={css.td}>{Number(e.CT ?? 0).toFixed(3)}</td>
                        <td style={css.td}>{Number(e.GI ?? 0).toFixed(3)}</td>
                        <td style={css.td}>{Number(e.Ip ?? 0).toFixed(2)}</td>
                        <td style={css.td}>{Number(e.vel ?? 0).toFixed(3)}</td>
                        <td style={css.td}>{Number(e.tt ?? 0).toFixed(2)}</td>
                        <td style={css.td}>{e.ok ? "OK" : "ALERTA"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
