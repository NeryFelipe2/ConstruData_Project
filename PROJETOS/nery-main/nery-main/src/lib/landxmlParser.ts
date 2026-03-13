// Parser LandXML para dados de rede de esgoto (Civil 3D export)
import type { TrechoRede, LogEntry } from './engineeringTypes';

type LogFn = (level: LogEntry['level'], module: string, message: string) => void;

/**
 * Parse LandXML file and extract sewer network data
 */
export function parseLandXMLData(xmlText: string, log: LogFn): TrechoRede[] {
  log('INFO', 'Parser XML', '📐 Iniciando leitura LandXML...');

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');

  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    log('ERROR', 'Parser XML', `Erro ao interpretar XML: ${parseError.textContent}`);
    throw new Error('Arquivo XML inválido');
  }

  // Estruturas (PVs) com coordenadas
  const estruturas = new Map<string, { x: number; y: number; z: number }>();
  const structs = doc.querySelectorAll('Struct');
  for (const struct of structs) {
    const name = struct.getAttribute('name') || '';
    const center = struct.querySelector('Center');
    if (center?.textContent) {
      const coords = center.textContent.trim().split(/\s+/).map(Number);
      if (coords.length >= 2) {
        estruturas.set(name, {
          y: coords[0],  // LandXML: northing first
          x: coords[1],
          z: coords[2] || 0,
        });
      }
    }
  }

  log('INFO', 'Parser XML', `${estruturas.size} estruturas (PVs) encontradas`);

  // Pipes (tubulações)
  const trechos: TrechoRede[] = [];
  const pipes = doc.querySelectorAll('Pipe');
  
  for (const pipe of pipes) {
    const name = pipe.getAttribute('name') || '';
    const refStart = pipe.getAttribute('refStart') || '';
    const refEnd = pipe.getAttribute('refEnd') || '';
    const length = parseFloat(pipe.getAttribute('length') || '0');

    if (length <= 0) continue;

    // Buscar diâmetro
    let dn = 0.3;
    const circPipe = pipe.querySelector('CircPipe');
    if (circPipe) {
      dn = parseFloat(circPipe.getAttribute('diameter') || '0.3');
      if (dn > 2) dn = dn / 1000; // mm → m
    }

    const montante = refStart || `PV-${trechos.length + 1}`;
    const jusante = refEnd || `PV-${trechos.length + 2}`;

    const coordMont = estruturas.get(montante);
    const coordJus = estruturas.get(jusante);

    const trecho: TrechoRede = {
      montante,
      jusante,
      extensao: Math.round(length * 100) / 100,
      dn,
      material: 'PVC',
      cotaTerrenoMontante: coordMont?.z || 0,
      cotaTerrenoJusante: coordJus?.z || 0,
      cotaFundoMontante: 0,
      cotaFundoJusante: 0,
      profundidade: 0,
      declividade: 0,
      tipoAcessorio: 'PV',
      nomeRua: '',
      coordX: coordMont?.x || 0,
      coordY: coordMont?.y || 0,
      vazaoM3s: 0,
      diametroCalculado: 0,
    };

    // Buscar cotas do coletor no pipe
    const invStart = pipe.getAttribute('inverteElStart');
    const invEnd = pipe.getAttribute('inverteElEnd');
    if (invStart) trecho.cotaFundoMontante = parseFloat(invStart);
    if (invEnd) trecho.cotaFundoJusante = parseFloat(invEnd);

    // Auto-calculate
    if (trecho.cotaTerrenoMontante > 0 && trecho.cotaFundoMontante > 0) {
      trecho.profundidade = trecho.cotaTerrenoMontante - trecho.cotaFundoMontante;
    }
    if (trecho.extensao > 0 && trecho.cotaFundoMontante > 0 && trecho.cotaFundoJusante > 0) {
      trecho.declividade = Math.abs(trecho.cotaFundoMontante - trecho.cotaFundoJusante) / trecho.extensao;
    }

    trechos.push(trecho);
  }

  // Se não encontrou PipeNetwork, tentar Parcels/Alignments
  if (trechos.length === 0) {
    log('WARNING', 'Parser XML', 'Nenhum PipeNetwork encontrado — verificando Alignments...');
    
    const alignments = doc.querySelectorAll('Alignment');
    for (const align of alignments) {
      const name = align.getAttribute('name') || `AL-${trechos.length + 1}`;
      const staStart = parseFloat(align.getAttribute('staStart') || '0');
      const length = parseFloat(align.getAttribute('length') || '0');
      
      if (length > 0) {
        trechos.push({
          montante: `${name}-INI`,
          jusante: `${name}-FIM`,
          extensao: Math.round(length * 100) / 100,
          dn: 0.3,
          material: 'PVC',
          cotaTerrenoMontante: 0,
          cotaTerrenoJusante: 0,
          cotaFundoMontante: 0,
          cotaFundoJusante: 0,
          profundidade: 0,
          declividade: 0,
          tipoAcessorio: 'PV',
          nomeRua: name,
          coordX: 0,
          coordY: 0,
          vazaoM3s: 0,
          diametroCalculado: 0,
        });
      }
    }
  }

  log('SUCCESS', 'Parser XML', `✓ LandXML: ${estruturas.size} PVs, ${trechos.length} trechos`);
  return trechos;
}
