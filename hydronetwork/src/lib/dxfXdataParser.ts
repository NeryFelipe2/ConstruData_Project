// Parser XDATA do ProSaneamento — roda 100% no browser
// Extrai PVs/PIs (INSERT com XDATA) e tubos (LWPOLYLINE com XDATA)
// Group codes XDATA: PH_DATCNX, PH_DATIDN, PH_DATTUB, PS_DATRUA

export interface RawPV {
  nome: string;
  tipo: string;
  num: number;
  x: number;
  y: number;
  ct: number;
  cf: number;
  prof: number;
  handle: string;
  nomeRua: string;
}

export interface RawTubo {
  pvIni: string;
  pvFim: string;
  ext: number;
  dn: number;
  material: string;
  rua: string;
  x1: number; y1: number;
  x2: number; y2: number;
  handleMont: string;
  handleJus: string;
}

export interface ParseResult {
  pvs: Map<string, RawPV>;
  tubos: RawTubo[];
  logs: string[];
}

export function parseDxfXdata(textoCompleto: string): ParseResult {
  const lines = textoCompleto.split(/\r?\n/);
  const total = lines.length;
  const pvs = new Map<string, RawPV>();
  const tubos: RawTubo[] = [];
  const logs: string[] = [];
  const handleMap = new Map<string, RawPV>(); // handle → PV for tube linking

  let i = 0;

  // Find ENTITIES section
  while (i < total) {
    if (lines[i].trim() === 'ENTITIES') break;
    i++;
  }
  if (i >= total) {
    logs.push('ENTITIES section not found');
    return { pvs, tubos, logs };
  }
  i++;

  // Entity-by-entity scan
  interface XdataEntry { code: number; value: string }
  interface Entity {
    type: string;
    handle: string;
    layer: string;
    x?: number; y?: number;
    px?: number[]; py?: number[];
    xd: Record<string, XdataEntry[]>;
    _app?: string;
  }

  let ent: Entity | null = null;

  function processEntity(e: Entity) {
    if (!e.xd || Object.keys(e.xd).length === 0) return;
    if (e.type === 'INSERT') decodePV(e);
    else if (e.type === 'LWPOLYLINE') decodeTubo(e);
  }

  function decodePV(e: Entity) {
    // PH_DATCNX: 1000[0]=tipo, 1000[1]=DN, 1040[2]=prof, 1040[3]=CT
    const cnx = e.xd['PH_DATCNX'] || [];
    const reals = cnx.filter(t => t.code === 1040).map(t => parseFloat(t.value));
    const strs = cnx.filter(t => t.code === 1000).map(t => t.value.replace(/"/g, '').trim());

    const prof = reals[2] ?? 0;
    const ct = reals[3] ?? 0;
    const cf = ct !== 0 || prof !== 0 ? +((ct - prof) ?? 0).toFixed(4) : 0;

    // PH_DATIDN: check for grouped {1040, 1000} pairs OR flat format
    const idn = e.xd['PH_DATIDN'] || [];
    let num = 0;
    let tipoTxt = '';

    // Try grouped format first (nery-style with 1002 { } groups)
    const idnReals = idn.filter(t => t.code === 1040).map(t => parseFloat(t.value));
    const idnStrs = idn.filter(t => t.code === 1000).map(t => t.value.replace(/"/g, '').trim());

    // Check for labeled groups (P.I., C.T., C.F., P.F.)
    let ctFromIdn = 0, cfFromIdn = 0, profFromIdn = 0;
    for (let g = 0; g < idnStrs.length; g++) {
      const label = idnStrs[g].toUpperCase();
      const val = idnReals[g] ?? 0;
      if (label.startsWith('P.I') || label.startsWith('P.V')) {
        num = Math.floor(val);
        tipoTxt = idnStrs[g];
      } else if (label.startsWith('C.T')) ctFromIdn = val;
      else if (label.startsWith('C.F')) cfFromIdn = val;
      else if (label.startsWith('P.F')) profFromIdn = val;
    }

    // Fallback: flat format (service-note-creator style)
    if (num === 0 && idnReals.length > 0) {
      num = Math.floor(idnReals[0]);
    }
    if (!tipoTxt && idnStrs.length > 0) {
      tipoTxt = idnStrs[0];
    }
    if (!tipoTxt && strs.length > 0) {
      tipoTxt = strs[0];
    }

    // Use IDN cotas if available, otherwise use DATCNX
    const finalCT = ctFromIdn || ct;
    const finalProf = profFromIdn || prof;
    const finalCF = cfFromIdn || (finalCT !== 0 || finalProf !== 0 ? +((finalCT - finalProf) ?? 0).toFixed(4) : 0);

    const nome = (tipoTxt || 'PI').toUpperCase().includes('V')
      ? `PV ${String(num).padStart(2, '0')}`
      : `PI ${String(num).padStart(2, '0')}`;

    // PS_DATRUA
    const ruaD = e.xd['PS_DATRUA'] || [];
    const nomeRua = ruaD.filter(t => t.code === 1000).map(t => t.value.replace(/"/g, '').trim())[0] || '';

    const pv: RawPV = {
      nome, tipo: tipoTxt || 'PI', num,
      x: e.x ?? 0, y: e.y ?? 0,
      ct: +(finalCT ?? 0).toFixed(4), cf: +(finalCF ?? 0).toFixed(4), prof: +(finalProf ?? 0).toFixed(4),
      handle: e.handle, nomeRua,
    };

    pvs.set(nome, pv);
    handleMap.set(e.handle, pv);
  }

  function decodeTubo(e: Entity) {
    const px: number[] = e.px ?? [];
    const py: number[] = e.py ?? [];
    if (px.length < 2 || py.length < 2) return;

    const x1 = px[0], y1 = py[0], x2 = px[px.length - 1], y2 = py[py.length - 1];
    // Calculate extension from all vertices
    let ext = 0;
    for (let j = 0; j < px.length - 1; j++) {
      ext += Math.sqrt((px[j + 1] - px[j]) ** 2 + (py[j + 1] - py[j]) ** 2);
    }
    if (ext < 0.01) return;

    const tub = e.xd['PH_DATTUB'] || [];
    const strsT = tub.filter(t => t.code === 1000).map(t => t.value.replace(/"/g, '').trim());
    const handles1005 = tub.filter(t => t.code === 1005).map(t => t.value.trim());
    const material = strsT[0] || 'Tubo PVC';
    let dn = 200;
    for (const s of strsT) {
      const n = parseInt(s);
      if (n >= 50 && n <= 3000) { dn = n; break; }
    }

    const ruaD = e.xd['PS_DATRUA'] || [];
    const rua = ruaD.filter(t => t.code === 1000).map(t => t.value.replace(/"/g, '').trim())[0] || '';

    // Try handle-based linking first (1005 codes in PH_DATTUB)
    const handleMont = handles1005[0] || '';
    const handleJus = handles1005[1] || '';
    let pv1Name = '';
    let pv2Name = '';

    if (handleMont && handleMap.has(handleMont)) {
      pv1Name = handleMap.get(handleMont)!.nome;
    }
    if (handleJus && handleMap.has(handleJus)) {
      pv2Name = handleMap.get(handleJus)!.nome;
    }

    // Fallback: nearest PV matching (5m radius)
    if (!pv1Name || !pv2Name) {
      const nearest = (px_: number, py_: number) => {
        let best = '', bd = 5;
        for (const [nm, pv] of pvs) {
          const d = Math.sqrt((pv.x - px_) ** 2 + (pv.y - py_) ** 2);
          if (d < bd) { bd = d; best = nm; }
        }
        return best;
      };
      if (!pv1Name) pv1Name = nearest(x1, y1);
      if (!pv2Name) pv2Name = nearest(x2, y2);
    }

    if (pv1Name && pv2Name && pv1Name !== pv2Name) {
      tubos.push({
        pvIni: pv1Name, pvFim: pv2Name,
        ext: +(ext ?? 0).toFixed(2), dn, material, rua,
        x1, y1, x2, y2,
        handleMont, handleJus,
      });
    }
  }

  // Main scan loop
  while (i < total - 1) {
    const code = lines[i].trim();
    const val = lines[i + 1].trim();

    // New entity
    if (code === '0') {
      if (ent) processEntity(ent);
      if (val === 'ENDSEC') break;
      ent = { type: val, handle: '', layer: '', xd: {} };
      i += 2;
      continue;
    }

    if (!ent) { i += 2; continue; }

    // Entity handle
    if (code === '5') { ent.handle = val; i += 2; continue; }

    // Layer
    if (code === '8') { ent.layer = val; i += 2; continue; }

    // INSERT coordinates
    if (ent.type === 'INSERT') {
      if (code === '10') { ent.x = parseFloat(val); i += 2; continue; }
      if (code === '20') { ent.y = parseFloat(val); i += 2; continue; }
    }

    // LWPOLYLINE coordinates
    if (ent.type === 'LWPOLYLINE') {
      if (code === '10') { (ent.px ??= []).push(parseFloat(val)); i += 2; continue; }
      if (code === '20') { (ent.py ??= []).push(parseFloat(val)); i += 2; continue; }
    }

    // XDATA (codes >= 1001)
    if (code === '1001') {
      ent._app = val;
      ent.xd[val] ??= [];
    } else if (ent._app && /^\d+$/.test(code) && parseInt(code) >= 1000) {
      const c = parseInt(code);
      if (c === 1001) {
        ent._app = val;
        ent.xd[val] ??= [];
      } else {
        ent.xd[ent._app].push({ code: c, value: val });
      }
    }

    i += 2;
  }

  // Process last entity
  if (ent) processEntity(ent);

  const withCT = [...pvs.values()].filter(p => p.ct !== 0).length;
  logs.push(`${pvs.size} PVs encontrados (${withCT} com cota CT)`);
  logs.push(`${tubos.length} trechos vinculados`);

  return { pvs, tubos, logs };
}
