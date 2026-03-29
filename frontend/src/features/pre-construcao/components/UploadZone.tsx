import { useRef, useState } from 'react'
import { nanoid } from 'nanoid'
import { UploadCloud, FileText, Box, Table2, X, Loader2, FlaskConical } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { importApi } from '@/lib/api'
import { useAppModeStore } from '@/store/appModeStore'
import { useBimStore } from '@/store/bimStore'
import { useMapaInterativoStore } from '@/store/mapaInterativoStore'
import { useNSStore } from '@/store/nsStore'
import { usePreConstrucaoStore } from '@/store/preConstrucaoStore'
import type { UploadedFile } from '@/store/preConstrucaoStore'
import { detectClauses } from '../hooks/useClauseDetection'
import { extractFromPdf, mockBimExtraction } from '../hooks/usePdfExtraction'

const ACCEPTED_EXTS = ['.pdf', '.ifc', '.rvt', '.dwg', '.dxf', '.landxml', '.xml', '.xlsx', '.docx']
const ACCEPT_ATTR = ACCEPTED_EXTS.join(',')
const MAX_FILES = 10

function getExt(filename: string): string {
  return filename.split('.').pop()?.toLowerCase() ?? ''
}

function FileIcon({ ext }: { ext: string }) {
  if (ext === 'pdf') {
    return <FileText size={16} style={{ color: '#ef4444' }} />
  }
  if (['ifc', 'rvt', 'dwg'].includes(ext)) {
    return <Box size={16} style={{ color: '#3b82f6' }} />
  }
  if (ext === 'xlsx') {
    return <Table2 size={16} style={{ color: '#22c55e' }} />
  }
  return <FileText size={16} style={{ color: '#a3a3a3' }} />
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function fallbackItemsFromTrechos(trechos: any[], sourceName: string) {
  return trechos.map((t, idx) => ({
    id: nanoid(),
    nsCode: `NS_${String(idx + 1).padStart(3, '0')}`,
    description: `Rede ${t.pv_ini || t.montante} -> ${t.pv_fim || t.jusante} DN${t.dn_mm || t.dn || '?'}`,
    quantity: t.ext_m || t.extensao || 0,
    unit: 'm',
    confidence: 100,
    source: sourceName,
    unitCost: t.custo_unitario,
    totalCost: t.custo,
    normalized: false,
  }))
}

export function UploadZone() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const isDemoMode = useAppModeStore((s) => s.isDemoMode)
  const loadDemoData = usePreConstrucaoStore((s) => s.loadDemoData)

  const {
    uploadedFiles,
    addFiles,
    removeFile,
    setTakeoffItems,
    setCostMatches,
    setClauses,
    setStep,
    setArtifacts,
    setLastImportSummary,
  } = usePreConstrucaoStore(useShallow((s) => ({
    uploadedFiles: s.uploadedFiles,
    addFiles: s.addFiles,
    removeFile: s.removeFile,
    setTakeoffItems: s.setTakeoffItems,
    setCostMatches: s.setCostMatches,
    setClauses: s.setClauses,
    setStep: s.setStep,
    setArtifacts: s.setArtifacts,
    setLastImportSummary: s.setLastImportSummary,
  })))

  function processFileList(fileList: FileList | null) {
    if (!fileList) return
    const existing = uploadedFiles.length
    const toAdd: UploadedFile[] = []
    for (let i = 0; i < fileList.length && existing + toAdd.length < MAX_FILES; i++) {
      const file = fileList[i]
      const ext = getExt(file.name)
      if (!ACCEPTED_EXTS.includes(`.${ext}`)) continue
      toAdd.push({
        name: file.name,
        size: file.size,
        type: file.type,
        ext,
        fileRef: file,
      })
    }
    if (toAdd.length > 0) addFiles(toAdd)
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
    setIsDragging(true)
  }

  function handleDragLeave() {
    setIsDragging(false)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragging(false)
    processFileList(e.dataTransfer.files)
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    processFileList(e.target.files)
    if (inputRef.current) inputRef.current.value = ''
  }

  async function initAnalysis() {
    if (uploadedFiles.length === 0) return
    setIsLoading(true)

    try {
      const allItems: any[] = []
      const allMatches: any[] = []
      let fullText = ''
      let importedNucleo = ''
      let allArtifacts: any[] = []

      for (const uf of uploadedFiles) {
        if (uf.ext === 'pdf') {
          const result = await extractFromPdf(uf.fileRef)
          allItems.push(...result.items)
          fullText += '\n' + result.text
          continue
        }

        if (['dwg', 'dxf', 'landxml', 'xml'].includes(uf.ext)) {
          try {
            const importResult = await importApi.importNsV5(uf.fileRef)
            const payload = importResult?.resultado

            if (importResult?.status === 'success' && payload) {
              importedNucleo = payload.nucleo || importedNucleo

              if (Array.isArray(payload.takeoff_items) && payload.takeoff_items.length > 0) {
                allItems.push(...payload.takeoff_items)
              } else if (Array.isArray(payload.trechos) && payload.trechos.length > 0) {
                allItems.push(...fallbackItemsFromTrechos(payload.trechos, uf.name))
              } else {
                if (payload.extensao_m) {
                  allItems.push({
                    id: nanoid(),
                    description: `Tubulacoes (Rede: ${payload.nucleo || 'Projeto'})`,
                    quantity: payload.extensao_m,
                    unit: 'm',
                    confidence: 100,
                    source: uf.name,
                  })
                }
                if (payload.pvs) {
                  allItems.push({
                    id: nanoid(),
                    description: 'Pocos de Visita (PVs/PIs)',
                    quantity: typeof payload.pvs === 'number' ? payload.pvs : Object.keys(payload.pvs).length,
                    unit: 'un',
                    confidence: 100,
                    source: uf.name,
                  })
                }
              }

              if (Array.isArray(payload.cost_matches) && payload.cost_matches.length > 0) {
                allMatches.push(...payload.cost_matches)
              }

              if (Array.isArray(payload.artifacts) && payload.artifacts.length > 0) {
                allArtifacts.push(...payload.artifacts)
              }
              continue
            }

            if (isDemoMode) {
              allItems.push(...mockBimExtraction(uf.name))
              continue
            }

            throw new Error('Backend nao retornou dados validos para este arquivo.')
          } catch (error) {
            if (isDemoMode) {
              console.warn('Motor falhou, usando mock (demo mode):', error)
              allItems.push(...mockBimExtraction(uf.name))
              continue
            }
            throw error
          }
        }

        if (isDemoMode) {
          allItems.push(...mockBimExtraction(uf.name))
        } else {
          throw new Error(`Formato nao suportado pelo motor: ${uf.ext}`)
        }
      }

      if (allItems.length === 0) {
        alert('Nenhum dado pode ser extraido dos arquivos selecionados.')
        return
      }

      setTakeoffItems(allItems)
      setCostMatches(allMatches)
      setArtifacts(allArtifacts)
      setLastImportSummary({
        nucleo: importedNucleo || 'IMPORTACAO_V5',
        sourceFiles: uploadedFiles.map((file) => file.name),
        takeoffCount: allItems.length,
        costMatchCount: allMatches.length,
        artifactCount: allArtifacts.length,
      })
      setClauses(detectClauses(fullText))
      setStep('extraction')

      await Promise.allSettled([
        useNSStore.getState().fetchNS(importedNucleo),
        useBimStore.getState().fetchFromApi(),
        useMapaInterativoStore.getState().fetchFromApi(),
      ])
    } catch (err) {
      console.error('Extraction error:', err)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 max-w-3xl mx-auto w-full">
      <div
        className={cn(
          'border-2 border-dashed rounded-xl p-10 flex flex-col items-center gap-3 cursor-pointer transition-colors',
          isDragging
            ? 'border-[#2abfdc] bg-[#2abfdc]/5'
            : 'border-[#1f3c5e] bg-[#14294e] hover:border-[#555]',
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
      >
        <UploadCloud
          size={40}
          className={cn(isDragging ? 'text-[#2abfdc]' : 'text-[#6b6b6b]')}
        />
        <p className="text-[#f5f5f5] text-sm font-medium">
          Arraste arquivos aqui ou clique para selecionar
        </p>
        <p className="text-[#6b6b6b] text-xs">
          Aceito: PDF, IFC, DWG, DXF, LandXML, XLSX, DOCX - max. {MAX_FILES} arquivos
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTR}
          className="hidden"
          onChange={handleInputChange}
        />
      </div>

      {uploadedFiles.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[#6b6b6b] text-xs font-medium uppercase tracking-wide">
            Arquivos selecionados ({uploadedFiles.length})
          </p>
          {uploadedFiles.map((uf) => (
            <div
              key={uf.name}
              className="flex items-center gap-3 bg-[#14294e] border border-[#20406a] rounded-lg px-3 py-2"
            >
              <FileIcon ext={uf.ext} />
              <span className="flex-1 text-[#f5f5f5] text-sm truncate">{uf.name}</span>
              <span className="text-[#6b6b6b] text-xs shrink-0">{formatSize(uf.size)}</span>
              <button
                onClick={(e) => { e.stopPropagation(); removeFile(uf.name) }}
                className="text-[#6b6b6b] hover:text-[#ef4444] transition-colors"
                aria-label="Remover arquivo"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {isDemoMode && uploadedFiles.length === 0 && (
        <button
          onClick={() => loadDemoData()}
          className="w-full py-2.5 rounded-lg text-sm font-semibold border-2 border-dashed border-[#2abfdc]/50 text-[#2abfdc] hover:bg-[#2abfdc]/5 transition-colors flex items-center justify-center gap-2"
        >
          <FlaskConical size={15} />
          Carregar dados de demonstracao
        </button>
      )}

      <button
        onClick={initAnalysis}
        disabled={uploadedFiles.length === 0 || isLoading}
        className={cn(
          'w-full py-3 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors',
          uploadedFiles.length > 0 && !isLoading
            ? 'bg-[#2abfdc] hover:bg-[#ea6c0a] text-white'
            : 'bg-[#20406a] text-[#6b6b6b] cursor-not-allowed',
        )}
      >
        {isLoading ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            Analisando arquivos...
          </>
        ) : (
          'Iniciar Analise'
        )}
      </button>
    </div>
  )
}
