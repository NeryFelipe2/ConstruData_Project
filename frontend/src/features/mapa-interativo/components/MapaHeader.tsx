/**
 * MapaHeader — Full toolbar for Mapa Interativo module.
 * Tools, basemap selector, UTM zone, import/export buttons.
 */
import { useState } from 'react'
import {
  Map, ZoomIn, ZoomOut, RotateCcw, Trash2, Save, FolderOpen,
  Plus, Link, MousePointer, Scissors, Move, Building2,
  ArrowRightLeft, Upload, Download, Maximize2, BarChart2,
} from 'lucide-react'
import { useMapaInterativoStore } from '@/store/mapaInterativoStore'
import { useProjetosStore }       from '@/store/projetosStore'
import { MapaImportModal }        from './MapaImportModal'
import { MapaExportModal }        from './MapaExportModal'
import { MapaTransformCrsModal }  from './MapaTransformCrsModal'
import type { MapTool, MapNetworkType } from '@/types'

const NETWORK_TYPE_OPTIONS: { id: MapNetworkType; label: string; color: string }[] = [
  { id: 'sewer',    label: 'Esgoto',   color: '#2abfdc' },
  { id: 'water',    label: 'Água',     color: '#38bdf8' },
  { id: 'drainage', label: 'Drenagem', color: '#4ade80' },
  { id: 'civil',    label: 'Civil',    color: '#94a3b8' },
  { id: 'generic',  label: 'Genérico', color: '#a78bfa' },
]

const UTM_ZONES = ['18S', '19S', '20S', '21S', '22S', '23S', '24S', '25S', '23N', '24N']

const TOOL_BUTTONS: { id: MapTool; label: string; icon: React.FC<{ size?: number; className?: string }> }[] = [
  { id: 'addNode',        label: 'Adicionar Ponto',   icon: Plus },
  { id: 'connect',        label: 'Ligar Pontos',       icon: Link },
  { id: 'deleteNode',     label: 'Excluir Nós',        icon: Trash2 },
  { id: 'deleteSegment',  label: 'Excluir Trechos',    icon: Scissors },
  { id: 'measure',        label: 'Medir Distância',    icon: MousePointer },
  { id: 'structure',      label: 'Modo Estrutura',     icon: Building2 },
]

export function MapaHeader({
  showAnalytics = false,
  onToggleAnalytics,
}: {
  showAnalytics?: boolean
  onToggleAnalytics?: () => void
}) {
  const nodes    = useMapaInterativoStore((s) => s.nodes)
  const segments = useMapaInterativoStore((s) => s.segments)
  const activeTool = useMapaInterativoStore((s) => s.activeTool)
  const basemap   = useMapaInterativoStore((s) => s.basemap)
  const utmZone   = useMapaInterativoStore((s) => s.utmZone)
  const history   = useMapaInterativoStore((s) => s.history)
  const activeNetworkType = useMapaInterativoStore((s) => s.activeNetworkType)
  const selectedProjectId = useMapaInterativoStore((s) => s.selectedProjectId)
  const setTool   = useMapaInterativoStore((s) => s.setTool)
  const undo      = useMapaInterativoStore((s) => s.undo)
  const clearAll  = useMapaInterativoStore((s) => s.clearAll)
  const setBasemap = useMapaInterativoStore((s) => s.setBasemap)
  const requestFit = useMapaInterativoStore((s) => s.requestFit)
  const setActiveNetworkType = useMapaInterativoStore((s) => s.setActiveNetworkType)
  const setSelectedProjectId = useMapaInterativoStore((s) => s.setSelectedProjectId)

  const projects = useProjetosStore((s) => s.projects)

  const [showImport, setShowImport]     = useState(false)
  const [showExport, setShowExport]     = useState(false)
  const [showTransform, setShowTransform] = useState(false)

  function handleImportBim() {
    import('@/store/bimStore').then(({ useBimStore }) => {
      const bimState = useBimStore.getState()
      const proj = bimState.project
      if (!proj) { alert('Nenhum projeto BIM ativo. Abra um projeto em /bim primeiro.'); return }
      if (proj.segments.length === 0) { alert('Projeto BIM nao possui segmentos.'); return }

      // Check if we have real geo-referenced coordinates (lat/lon in PV data)
      const hasRealCoords = proj.segments.some((seg) => {
        if (seg.vertices.length < 2) return false
        const [x1, y1] = seg.vertices[0]
        // Real UTM coords are typically > 100000; fabricated ones are small
        return Math.abs(x1) > 1000 || Math.abs(y1) > 1000
      })

      if (!hasRealCoords) {
        alert('Segmentos BIM nao possuem coordenadas georeferenciadas reais. Importe um arquivo com geometria valida.')
        return
      }

      const { addNode, addSegment } = useMapaInterativoStore.getState()

      proj.segments.forEach((seg) => {
        if (seg.vertices.length < 2) return
        const [x1, y1] = seg.vertices[0]
        const [x2, y2] = seg.vertices[seg.vertices.length - 1]
        // Use X/Y directly as lng/lat (UTM or local CRS — MapaCanvas handles projection)
        const n1 = { lat: y1, lng: x1, nodeType: 'junction' as const }
        const n2 = { lat: y2, lng: x2, nodeType: 'endpoint' as const }
        addNode({ ...n1 })
        addNode({ ...n2 })
        const state = useMapaInterativoStore.getState()
        const last2 = state.nodes.slice(-2)
        if (last2.length === 2) {
          addSegment({ fromNodeId: last2[0].id, toNodeId: last2[1].id, networkType: 'civil' as MapNetworkType, label: seg.trechoCode })
        }
      })
      requestFit()
    }).catch(() => alert('Erro ao acessar dados BIM.'))
  }

  function handleImportPlanejamento() {
    // Import planning trechos only if map already has real geometry from backend
    const currentNodes = useMapaInterativoStore.getState().nodes
    if (currentNodes.length === 0) {
      alert('Nenhuma geometria real no mapa. Importe um arquivo com coordenadas reais primeiro ou use a API parametrica.')
      return
    }
    import('@/store/planejamentoStore').then(({ usePlanejamentoStore }) => {
      const state = usePlanejamentoStore.getState()
      const trechos = state.trechos ?? []
      if (trechos.length === 0) { alert('Nenhum trecho encontrado no módulo Planejamento.'); return }
      // Planning trechos don't carry coordinates — they enrich existing map segments with labels
      alert(`${trechos.length} trechos de planejamento encontrados. Use a importacao via API (upload DXF/LandXML) para geometria real.`)
    }).catch(() => alert('Erro ao acessar dados de Planejamento.'))
  }

  function handleSave() {
    const { nodes, segments } = useMapaInterativoStore.getState()
    const data = JSON.stringify({ nodes, segments }, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url; a.download = 'mapa-interativo.json'; a.click()
    URL.revokeObjectURL(url)
  }

  function handleLoad() {
    const input = document.createElement('input')
    input.type = 'file'; input.accept = '.json'
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) return
      file.text().then((text) => {
        try {
          const data = JSON.parse(text)
          if (data.nodes && data.segments) {
            useMapaInterativoStore.setState({ nodes: data.nodes, segments: data.segments, history: [] })
            requestFit()
          }
        } catch { alert('Arquivo JSON inválido.') }
      })
    }
    input.click()
  }

  const isToolActive = (id: MapTool) => activeTool === id

  return (
    <>
      <div className="bg-gray-900 border-b border-gray-800 px-4 py-2 flex flex-col gap-2">
        {/* Row 1: Title + counters */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-orange-600 flex items-center justify-center">
              <Map size={14} className="text-white" />
            </div>
            <span className="text-sm font-bold text-white">Mapa Interativo</span>
          </div>
          <span className="text-xs text-gray-500 font-mono">
            {nodes.length} PONTOS · {segments.length} TRECHOS
          </span>
        </div>

        {/* Row 2: Tool buttons */}
        <div className="flex items-center gap-1 flex-wrap">
          {/* View tools */}
          <ToolBtn label="Ajustar" icon={<Maximize2 size={13} />} onClick={() => requestFit()} />
          <ToolBtn label="Desfazer" icon={<RotateCcw size={13} />} onClick={undo} disabled={history.length === 0} />
          <ToolBtn label="Limpar" icon={<Trash2 size={13} />} onClick={clearAll} danger />
          <ToolBtn label="Salvar" icon={<Save size={13} />} onClick={handleSave} />
          <ToolBtn label="Carregar" icon={<FolderOpen size={13} />} onClick={handleLoad} />

          <div className="w-px h-5 bg-gray-700 mx-1" />

          {/* Editing tools */}
          {TOOL_BUTTONS.map((tb) => (
            <ToolBtn
              key={tb.id}
              label={tb.label}
              icon={<tb.icon size={13} />}
              active={isToolActive(tb.id)}
              danger={tb.id === 'deleteNode' || tb.id === 'deleteSegment'}
              onClick={() => setTool(isToolActive(tb.id) ? 'idle' : tb.id)}
            />
          ))}

          <ToolBtn label="Mover em Massa" icon={<Move size={13} />} onClick={() => {}} />

          <div className="w-px h-5 bg-gray-700 mx-1" />

          {/* CRS + UTM */}
          <ToolBtn label="Transf. CRS" icon={<ArrowRightLeft size={13} />} onClick={() => setShowTransform(true)} />
          <select
            value={utmZone}
            onChange={(e) => useMapaInterativoStore.setState({ utmZone: e.target.value })}
            className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300 focus:outline-none"
          >
            {UTM_ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>

          <div className="w-px h-5 bg-gray-700 mx-1" />

          {/* Basemap */}
          <select
            value={basemap}
            onChange={(e) => setBasemap(e.target.value as typeof basemap)}
            className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300 focus:outline-none"
          >
            <option value="satellite">Satélite</option>
            <option value="streets">Ruas (Voyager)</option>
            <option value="dark">Escuro</option>
            <option value="light">Claro</option>
            <option value="outdoors">Relevo</option>
          </select>

          <div className="w-px h-5 bg-gray-700 mx-1" />

          {/* Import BIM / Planejamento */}
          <ToolBtn label="Importar BIM"    icon={<ZoomIn size={13} />}  onClick={handleImportBim} />
          <ToolBtn label="Import. Trechos" icon={<ZoomOut size={13} />} onClick={handleImportPlanejamento} />

          <div className="w-px h-5 bg-gray-700 mx-1" />

          {/* Import / Export */}
          <ToolBtn label="Importar" icon={<Upload size={13} />}   onClick={() => setShowImport(true)} />
          <ToolBtn label="Exportar" icon={<Download size={13} />} onClick={() => setShowExport(true)} />

          <div className="w-px h-5 bg-gray-700 mx-1" />

          {/* Analytics toggle */}
          <ToolBtn
            label="Análise 3D/4D/5D"
            icon={<BarChart2 size={13} />}
            active={showAnalytics}
            onClick={() => onToggleAnalytics?.()}
          />

          <div className="w-px h-5 bg-gray-700 mx-1" />

          {/* Project selector */}
          <select
            value={selectedProjectId ?? ''}
            onChange={(e) => setSelectedProjectId(e.target.value || null)}
            className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300 focus:outline-none max-w-[140px]"
          >
            <option value="">(Nenhum projeto)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <div className="w-px h-5 bg-gray-700 mx-1" />

          {/* Network type pills (for connect tool) */}
          <span className="text-[10px] text-gray-500 self-center">Tipo:</span>
          {NETWORK_TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => setActiveNetworkType(opt.id)}
              title={`Tipo de rede: ${opt.label}`}
              className={`px-2 py-1 rounded text-[10px] font-semibold border transition-colors ${
                activeNetworkType === opt.id
                  ? 'text-white border-transparent'
                  : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-gray-200'
              }`}
              style={activeNetworkType === opt.id ? { background: opt.color, borderColor: opt.color } : {}}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {showImport    && <MapaImportModal    onClose={() => setShowImport(false)} />}
      {showExport    && <MapaExportModal    onClose={() => setShowExport(false)} />}
      {showTransform && <MapaTransformCrsModal onClose={() => setShowTransform(false)} defaultZone={useMapaInterativoStore.getState().utmZone} />}
    </>
  )
}

// ─── ToolBtn ─────────────────────────────────────────────────────────────────

function ToolBtn({
  label, icon, onClick, active = false, danger = false, disabled = false,
}: {
  label: string
  icon: React.ReactNode
  onClick: () => void
  active?: boolean
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? 'bg-orange-600 text-white'
          : danger
            ? 'bg-red-900/40 text-red-400 hover:bg-red-900/70'
            : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white'
      }`}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}
