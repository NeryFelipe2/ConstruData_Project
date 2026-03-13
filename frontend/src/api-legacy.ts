type AnyObj = Record<string, any>;

async function postJSON(url: string, payload: AnyObj = {}) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const txt = await r.text();
  let data: any = {};
  try {
    data = txt ? JSON.parse(txt) : {};
  } catch {
    data = { raw: txt };
  }
  if (!r.ok) {
    throw new Error(data?.erro || data?.error || String(data?.raw || `HTTP ${r.status}`));
  }
  return data;
}

function ensureObj(v: any): AnyObj {
  if (Array.isArray(v)) return { trechos: v };
  if (v && typeof v === "object") return v;
  return {};
}

function pickFirstTrecho(payload: any) {
  const p = ensureObj(payload);
  const arr = Array.isArray(p.trechos) ? p.trechos : [];
  return arr.length ? arr[0] : {};
}

function addBusinessDays(baseDate: string, businessDays: number) {
  const date = new Date(`${baseDate}T00:00:00`);
  let added = 0;
  while (added < businessDays) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) added += 1;
  }
  return date.toLocaleDateString("pt-BR");
}

function buildCronogramaPayload(payload: any) {
  const p = ensureObj(payload);
  const trechos = Array.isArray(p.trechos) ? p.trechos : [];
  const cfg = ensureObj(p.cfg);
  const prod =
    Number(cfg.prod_assentamento_md ?? 80) *
    Number(cfg.n_equipes_assentamento ?? 1) *
    Number(cfg.eficiencia_campo ?? 0.85);
  const produtividade = prod > 0 ? prod : 1;

  const tasks = trechos.map((t: any, index: number) => ({
    id: String(index + 1),
    name: `${t.montante ?? `Trecho ${index + 1}`} -> ${t.jusante ?? ""}`,
    duration: Math.max(1, Math.ceil(Number(t.extensao ?? 1) / produtividade)),
    deps: index === 0 ? [] : [{ pred: String(index), type: "FS", lag: 0 }],
  }));

  return { tasks, trechos, cfg };
}

function normalizeCronogramaResponse(data: any, payload: any) {
  const source = buildCronogramaPayload(payload);
  const startDate = String(source.cfg.data_inicio_obra ?? "2025-03-01");
  const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
  const trechos = tasks.map((task: any, index: number) => {
    const trecho = source.trechos[index] ?? {};
    return {
      montante: trecho.montante ?? task.name,
      jusante: trecho.jusante ?? "",
      dataInicio: addBusinessDays(startDate, Math.round(Number(task.early_start ?? 0))),
      dataFim: addBusinessDays(startDate, Math.round(Number(task.early_finish ?? 0))),
      durDias: Math.round(Number(task.duration ?? 0)),
      critical: Boolean(task.critical),
    };
  });

  return { ...data, trechos };
}

function normalizeOS(payload: any): AnyObj {
  const p = ensureObj(payload);
  const mont = ensureObj(p.mont);
  const jus = ensureObj(p.jus);
  const cfg = ensureObj(p.cfg);
  const t = pickFirstTrecho(payload);

  const dn = Number(mont.dn ?? t.dn ?? t.diametro ?? 200);
  const ext = Number(cfg.extensao ?? t.extensao ?? t.comprimento ?? 50);

  return {
    mont: {
      nome: mont.nome ?? t.montante ?? "PV-M",
      ct: Number(mont.ct ?? t.cotaTerrenoMontante ?? 100),
      gi: Number(mont.gi ?? t.cotaFundoMontante ?? 98),
      dn,
      mat: mont.mat ?? t.material ?? "PVC",
      rua: mont.rua ?? t.nomeRua ?? "SEM RUA",
      ext,
    },
    jus: {
      nome: jus.nome ?? t.jusante ?? "PV-J",
      ct: Number(jus.ct ?? t.cotaTerrenoJusante ?? 99.5),
      gi: Number(jus.gi ?? t.cotaFundoJusante ?? 97.5),
      dn,
      mat: jus.mat ?? t.material ?? "PVC",
    },
    cfg: {
      numOS: cfg.numOS ?? "OS-0001",
      espacamento: Number(cfg.espacamento ?? 20),
      arPadrao: Number(cfg.arPadrao ?? 0.2),
      pop: Number(cfg.pop ?? 2000),
      taxa: Number(cfg.taxa ?? 180),
      k1: Number(cfg.k1 ?? 1.2),
      k2: Number(cfg.k2 ?? 1.5),
      coef: Number(cfg.coef ?? 0.8),
      extensao: ext,
    },
  };
}

(window as any).apiCronograma = (payload: any = {}) =>
  postJSON("/api/cronograma_cpm", buildCronogramaPayload(payload)).then((data) =>
    normalizeCronogramaResponse(data, payload)
  );
(window as any).apiCalcularOS = (payload: any = {}) =>
  postJSON("/api/calcular_os", normalizeOS(payload));
(window as any).apiHidraulica = (payload: any = {}) =>
  postJSON("/api/hidraulica", ensureObj(payload));
(window as any).apiQuantitativos = (payload: any = {}) =>
  postJSON("/api/quantitativos", ensureObj(payload));
(window as any).apiBDI = (payload: any = {}) => postJSON("/api/bdi", ensureObj(payload));

export {};
