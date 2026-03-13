// ============================================================================
// PARSER IFC — Lê arquivos IFC (BIM) no navegador via web-ifc
// Extrai IfcPipeSegment, IfcFlowSegment, IfcDistributionElement (tubulações)
// e IfcDistributionPort, IfcJunctionBox (PVs/estruturas)
// ============================================================================

import type { TrechoRede, LogEntry } from './engineeringTypes';

type LogFn = (level: LogEntry['level'], module: string, message: string) => void;

// IFC Entity Type IDs (from IFC4 schema)
const IFC_TYPES = {
  IfcPipeSegment: 4231323485,
  IfcPipeFitting: 4278956645,
  IfcFlowSegment: 987401354,
  IfcFlowFitting: 4278956645,
  IfcDistributionElement: 1945004755,
  IfcBuildingElementProxy: 1095909175,
};

function normalize(s: any): string {
  if (!s) return '';
  return String(s).trim();
}

function parseNum(val: any): number {
  if (val === null || val === undefined) return 0;
  const n = parseFloat(String(val).replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

// ── Fallback: Parse IFC STEP text directly ──────────────────────────────────
// IFC files are text (STEP format). We can extract pipe data even without WASM.

function parseIFCText(text: string, log: LogFn): TrechoRede[] {
  log('INFO', 'IFC Text', '📄 Parseando IFC como texto STEP...');
  
  const lines = text.split('\n');
  const entities = new Map<string, string>(); // #ID → line content
  
  // First pass: index all entities
  for (const line of lines) {
    const match = line.match(/^(#\d+)\s*=\s*(.+);?\s*$/);
    if (match) {
      entities.set(match[1], match[2]);
    }
  }
  
  log('INFO', 'IFC Text', `${entities.size} entidades IFC encontradas`);
  
  // Find pipe-related entities
  const pipeEntities: Array<{ id: string; type: string; content: string }> = [];
  const structureEntities: Array<{ id: string; type: string; content: string }> = [];
  
  for (const [id, content] of entities) {
    const upper = content.toUpperCase();
    if (upper.startsWith('IFCPIPESEGMENT') || upper.startsWith('IFCFLOWSEGMENT') || 
        upper.includes('PIPE') && upper.startsWith('IFC')) {
      pipeEntities.push({ id, type: 'pipe', content });
    }
    if (upper.startsWith('IFCJUNCTIONBOX') || upper.startsWith('IFCDISTRIBUTIONPORT') ||
        upper.startsWith('IFCFLOWFITTING') || upper.startsWith('IFCPIPEFITTING')) {
      structureEntities.push({ id, type: 'structure', content });
    }
  }
  
  log('INFO', 'IFC Text', `Tubulações: ${pipeEntities.length} | Estruturas: ${structureEntities.length}`);
  
  // Extract names and properties from pipe entities
  const trechos: TrechoRede[] = [];
  
  for (let i = 0; i < pipeEntities.length; i++) {
    const pipe = pipeEntities[i];
    
    // Try to extract name from IFCPIPESEGMENT('GlobalId','OwnerHistory','Name','Description',...)
    const nameMatch = pipe.content.match(/[,(]'([^']*)'[,)]/g);
    let name = '';
    let description = '';
    
    if (nameMatch && nameMatch.length >= 3) {
      // Typically: Type('guid', #ref, 'Name', 'Description', ...)
      name = (nameMatch[2] || '').replace(/[',]/g, '').trim();
      if (nameMatch[3]) description = nameMatch[3].replace(/[',]/g, '').trim();
    }
    
    // Try to find associated property sets for dimensions
    let dn = 0;
    let length = 0;
    let material = '';
    
    // Search for property references to this entity
    for (const [, propContent] of entities) {
      if (propContent.includes(pipe.id)) {
        // Look for dimensions
        const diamMatch = propContent.match(/(?:Diameter|DN|NominalDiameter)[^,]*[,\s]+([\d.]+)/i);
        if (diamMatch) dn = parseNum(diamMatch[1]);
        
        const lenMatch = propContent.match(/(?:Length|Comprimento)[^,]*[,\s]+([\d.]+)/i);
        if (lenMatch) length = parseNum(lenMatch[1]);
        
        const matMatch = propContent.match(/(?:Material|PipeMaterial)[^,]*'([^']+)'/i);
        if (matMatch) material = matMatch[1];
      }
    }
    
    // Also try to extract DN from name/description
    if (dn === 0) {
      const dnFromName = name.match(/(\d{2,4})/);
      if (dnFromName) {
        const val = parseInt(dnFromName[1]);
        if (val >= 50 && val <= 3000) dn = val;
      }
    }
    
    if (dn > 2) dn = dn / 1000; // mm → m
    
    const montante = name || `PIPE-${i + 1}`;
    const jusante = `PIPE-${i + 2}`;
    
    trechos.push({
      montante,
      jusante,
      extensao: length || 0,
      dn: dn || 0.15,
      material: material || 'PVC',
      cotaTerrenoMontante: 0,
      cotaTerrenoJusante: 0,
      cotaFundoMontante: 0,
      cotaFundoJusante: 0,
      profundidade: 0,
      declividade: 0,
      tipoAcessorio: 'PV',
      nomeRua: description,
      coordX: 0,
      coordY: 0,
      vazaoM3s: 0,
      diametroCalculado: 0,
    });
  }
  
  return trechos;
}

// ── Main IFC Parser ─────────────────────────────────────────────────────────

export async function parseIFCData(buffer: ArrayBuffer, fileName: string, log: LogFn): Promise<TrechoRede[]> {
  log('INFO', 'Parser IFC', `🏗️ Lendo arquivo IFC: ${fileName} (${(buffer.byteLength / 1024).toFixed(0)} KB)`);
  
  // Try web-ifc first
  try {
    log('INFO', 'Parser IFC', '⚙️ Inicializando motor IFC (WebAssembly)...');
    const WebIFC = await import('web-ifc');
    const ifcApi = new WebIFC.IfcAPI();
    
    // Initialize with WASM path
    await ifcApi.Init();
    
    const data = new Uint8Array(buffer);
    const modelID = ifcApi.OpenModel(data);
    
    log('SUCCESS', 'Parser IFC', '✅ Modelo IFC carregado com sucesso');
    
    const trechos: TrechoRede[] = [];
    let pipeCount = 0;
    
    // Try to get pipe segments
    const pipeTypeIds = [
      IFC_TYPES.IfcPipeSegment,
      IFC_TYPES.IfcFlowSegment,
      IFC_TYPES.IfcDistributionElement,
      IFC_TYPES.IfcBuildingElementProxy,
    ];
    
    for (const typeId of pipeTypeIds) {
      try {
        const elements = ifcApi.GetLineIDsWithType(modelID, typeId);
        if (!elements || elements.size() === 0) continue;
        
        const typeName = Object.entries(IFC_TYPES).find(([, v]) => v === typeId)?.[0] || `Type${typeId}`;
        log('INFO', 'Parser IFC', `📦 ${typeName}: ${elements.size()} elementos`);
        
        for (let i = 0; i < elements.size(); i++) {
          const elementId = elements.get(i);
          try {
            const props = ifcApi.GetLine(modelID, elementId);
            
            pipeCount++;
            let name = '';
            let description = '';
            let dn = 0;
            let material = 'PVC';
            
            // Extract basic properties
            if (props.Name?.value) name = normalize(props.Name.value);
            if (props.Description?.value) description = normalize(props.Description.value);
            if (props.Tag?.value) name = name || normalize(props.Tag.value);
            
            // Try to read related property sets
            try {
              const relDefines = ifcApi.GetLineIDsWithType(modelID, 4186316022); // IfcRelDefinesByProperties
              for (let r = 0; r < relDefines.size(); r++) {
                try {
                  const rel = ifcApi.GetLine(modelID, relDefines.get(r));
                  const relatedObjects = rel.RelatedObjects;
                  if (!relatedObjects) continue;
                  const isRelated = Array.isArray(relatedObjects) 
                    ? relatedObjects.some((o: any) => o?.value === elementId)
                    : relatedObjects?.value === elementId;
                  if (!isRelated) continue;
                  
                  const psetRef = rel.RelatingPropertyDefinition;
                  if (!psetRef?.value) continue;
                  const pset = ifcApi.GetLine(modelID, psetRef.value);
                  if (!pset?.HasProperties) continue;
                  
                  for (const propRef of pset.HasProperties) {
                    if (!propRef?.value) continue;
                    try {
                      const prop = ifcApi.GetLine(modelID, propRef.value);
                      const propName = (prop?.Name?.value || '').toUpperCase();
                      const propVal = prop?.NominalValue?.value;
                      
                      if (propName.includes('DIAMETER') || propName.includes('DN') || propName.includes('DIAMETRO')) {
                        dn = parseNum(propVal);
                      }
                      if (propName.includes('MATERIAL')) {
                        material = normalize(propVal) || material;
                      }
                    } catch { /* skip individual prop errors */ }
                  }
                } catch { /* skip rel errors */ }
              }
            } catch { /* property sets traversal failed */ }
            
            if (dn > 2) dn = dn / 1000;
            
            trechos.push({
              montante: name || `IFC-${pipeCount}`,
              jusante: `IFC-${pipeCount + 1}`,
              extensao: 0,
              dn: dn || 0.15,
              material,
              cotaTerrenoMontante: 0,
              cotaTerrenoJusante: 0,
              cotaFundoMontante: 0,
              cotaFundoJusante: 0,
              profundidade: 0,
              declividade: 0,
              tipoAcessorio: 'PV',
              nomeRua: description,
              coordX: 0,
              coordY: 0,
              vazaoM3s: 0,
              diametroCalculado: 0,
            });
          } catch (err) {
            log('DEBUG', 'Parser IFC', `Erro ao ler elemento ${elementId}: ${err}`);
          }
        }
      } catch { /* type may not exist in this schema */ }
    }
    
    ifcApi.CloseModel(modelID);
    
    if (trechos.length > 0) {
      log('SUCCESS', 'Parser IFC', `✅ ${trechos.length} elementos de tubulação extraídos via WebAssembly`);
      return trechos;
    }
    
    log('WARNING', 'Parser IFC', '⚠️ Nenhuma tubulação encontrada via WebAssembly. Tentando parser de texto...');
  } catch (err) {
    log('WARNING', 'Parser IFC', `⚠️ Motor WASM indisponível: ${err}. Usando parser de texto...`);
  }
  
  // Fallback: parse as text (STEP format)
  const text = new TextDecoder('utf-8').decode(buffer);
  const trechos = parseIFCText(text, log);
  
  if (trechos.length > 0) {
    log('SUCCESS', 'Parser IFC', `✅ ${trechos.length} tubulações extraídas (parser de texto)`);
  } else {
    log('WARNING', 'Parser IFC', '⚠️ Nenhuma tubulação encontrada no IFC.');
    log('INFO', 'Parser IFC', '💡 Este IFC pode não conter IfcPipeSegment. Verifique o modelo no BIM Vision.');
    log('INFO', 'Parser IFC', '💡 Alternativa: exporte CSV via Civil 3D Report Manager ou Revit Schedule.');
  }
  
  return trechos;
}
