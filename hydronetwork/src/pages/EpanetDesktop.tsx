/**
 * EpanetDesktop.tsx — EPANET 2.3 Desktop Layout
 *
 * 3-panel layout mimicking the real EPANET 2.3 desktop application:
 * - Toolbar (top)
 * - Network Browser (left panel)
 * - Network Canvas (center)
 * - Property Editor (right panel)
 * - Status Bar (bottom)
 */
import { useCallback, useRef } from 'react';
import { useEpanetState } from '@/components/epanet/useEpanetState';
import EpanetToolbar from '@/components/epanet/EpanetToolbar';
import NetworkBrowser from '@/components/epanet/NetworkBrowser';
import NetworkCanvas from '@/components/epanet/NetworkCanvas';
import PropertyEditor from '@/components/epanet/PropertyEditor';
import EpanetStatusBar from '@/components/epanet/EpanetStatusBar';
import { toast } from 'sonner';

export default function EpanetDesktop() {
  const state = useEpanetState();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleOpen = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result as string;
      if (content) {
        state.importINP(content);
        toast.success(`Importado: ${file.name}`, {
          description: `${state.junctions.length} nós, ${state.pipes.length} tubos`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }, [state]);

  const handleSave = useCallback(() => {
    const inp = state.exportINP();
    const blob = new Blob([inp], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rede.inp';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Arquivo .INP exportado');
  }, [state]);

  const handleNew = useCallback(() => {
    state.clearAll();
    toast.info('Rede limpa');
  }, [state]);

  const handleLoadExample = useCallback(() => {
    state.loadExample();
    toast.success('Exemplo carregado', {
      description: 'Rede demo com junções, reservatório, tanque e tubulações',
    });
  }, [state]);

  const handleRun = useCallback(async () => {
    try {
      await state.runSimulation();
      if (state.simStatus === 'converged') {
        toast.success('Simulação convergida');
        state.setShowResults(true);
      }
    } catch (err: any) {
      toast.error('Erro na simulação', { description: err.message });
    }
  }, [state]);

  return (
    <div className="h-screen w-full flex flex-col bg-background overflow-hidden">
      {/* Hidden file input for INP import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".inp,.INP"
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* Row 1: Toolbar */}
      <EpanetToolbar
        activeTool={state.activeTool}
        setActiveTool={state.setActiveTool}
        onRun={handleRun}
        onOpen={handleOpen}
        onSave={handleSave}
        onNew={handleNew}
        onLoadExample={handleLoadExample}
        isRunning={state.simStatus === 'running'}
        progress={state.progress}
        showLabels={state.showLabels}
        setShowLabels={state.setShowLabels}
        showResults={state.showResults}
        setShowResults={state.setShowResults}
      />

      {/* Row 2: Browser | Canvas | PropertyEditor */}
      <div className="flex-1 flex min-h-0">
        {/* Left: Network Browser */}
        <div className="w-[220px] border-r border-border overflow-y-auto bg-card shrink-0">
          <NetworkBrowser
            junctions={state.junctions}
            reservoirs={state.reservoirs}
            tanks={state.tanks}
            pipes={state.pipes}
            pumps={state.pumps}
            valves={state.valves}
            patterns={state.patterns}
            curves={state.curves}
            nodeResults={state.nodeResults}
            linkResults={state.linkResults}
            selectedElement={state.selectedElement}
            onSelect={state.setSelectedElement}
          />
        </div>

        {/* Center: Network Canvas */}
        <div className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-900">
          <NetworkCanvas
            junctions={state.junctions}
            reservoirs={state.reservoirs}
            tanks={state.tanks}
            pipes={state.pipes}
            pumps={state.pumps}
            valves={state.valves}
            coords={state.coords}
            vertices={state.vertices}
            nodeResults={state.nodeResults}
            linkResults={state.linkResults}
            selectedElement={state.selectedElement}
            activeTool={state.activeTool}
            showLabels={state.showLabels}
            showResults={state.showResults}
            pipeStartNode={state.pipeStartNode}
            onSelect={state.setSelectedElement}
            onAddNode={(type, x, y) => {
              if (type === 'junction') state.addJunction(x, y);
              else if (type === 'reservoir') state.addReservoir(x, y);
              else if (type === 'tank') state.addTank(x, y);
            }}
            onAddPipe={(n1, n2) => state.addPipe(n1, n2)}
            onMoveNode={state.moveNode}
            setPipeStartNode={state.setPipeStartNode}
          />
        </div>

        {/* Right: Property Editor */}
        <div className="w-[260px] border-l border-border overflow-y-auto bg-card shrink-0">
          <PropertyEditor
            selectedElement={state.selectedElement}
            junctions={state.junctions}
            reservoirs={state.reservoirs}
            tanks={state.tanks}
            pipes={state.pipes}
            pumps={state.pumps}
            valves={state.valves}
            nodeResults={state.nodeResults}
            linkResults={state.linkResults}
            patterns={state.patterns}
            curves={state.curves}
            onUpdate={state.updateElement}
            onDelete={state.deleteElement}
          />
        </div>
      </div>

      {/* Row 3: Status Bar */}
      <EpanetStatusBar
        simStatus={state.simStatus}
        simMessage={state.simMessage}
        junctionCount={state.junctions.length}
        reservoirCount={state.reservoirs.length}
        tankCount={state.tanks.length}
        pipeCount={state.pipes.length}
        pumpCount={state.pumps.length}
        valveCount={state.valves.length}
        totalLength={state.totalLength}
        config={state.config}
        progress={state.progress}
      />
    </div>
  );
}
