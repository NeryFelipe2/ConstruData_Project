/**
 * NetworkCanvas — Interactive SVG canvas for the EPANET network map
 *
 * Handles pan, zoom, node drag, drawing tools and rendering of
 * junctions, reservoirs, tanks, pipes, pumps, valves with result overlays.
 */
import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import type {
  Junction,
  Reservoir,
  Tank,
  Pipe,
  Pump,
  Valve,
  Coord,
  Vertex,
  NodeResult,
  LinkResult,
  SelectedElement,
  DrawingTool,
} from './epanetTypes';

// ── Props ────────────────────────────────────────────────────
export interface NetworkCanvasProps {
  junctions: Junction[];
  reservoirs: Reservoir[];
  tanks: Tank[];
  pipes: Pipe[];
  pumps: Pump[];
  valves: Valve[];
  coords: Coord[];
  vertices: Vertex[];
  nodeResults: NodeResult[];
  linkResults: LinkResult[];
  selectedElement: SelectedElement | null;
  activeTool: DrawingTool;
  showLabels: boolean;
  showResults: boolean;
  pipeStartNode: string | null;
  onSelect: (el: SelectedElement | null) => void;
  onAddNode: (type: 'junction' | 'reservoir' | 'tank', x: number, y: number) => void;
  onAddPipe: (type: 'pipe' | 'pump' | 'valve', node1: string, node2: string) => void;
  onMoveNode: (id: string, x: number, y: number) => void;
  setPipeStartNode: (id: string | null) => void;
}

// ── Constants ────────────────────────────────────────────────
const PADDING = 60;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 20;
const GRID_STEP = 50;
const NODE_R = 6;
const RES_R = 8;
const TANK_R = 8;

// ── Color helpers ────────────────────────────────────────────
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function rgbStr(r: number, g: number, b: number) {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/**
 * Pressure gradient:  low (< 10) red -> yellow -> green -> blue (> 40)
 */
function pressureToColor(p: number | undefined | null): string {
  if (p == null) return '#3b82f6';
  if (p < 0)  return '#ef4444';
  if (p < 10) return rgbStr(lerp(239, 234, p / 10), lerp(68, 179, p / 10), lerp(68, 8, p / 10));
  if (p < 25) return rgbStr(lerp(234, 34, (p - 10) / 15), lerp(179, 197, (p - 10) / 15), lerp(8, 94, (p - 10) / 15));
  if (p < 40) return rgbStr(lerp(34, 59, (p - 25) / 15), lerp(197, 130, (p - 25) / 15), lerp(94, 246, (p - 25) / 15));
  return '#3b82f6';
}

/**
 * Velocity gradient: 0 green -> 1 yellow -> 2+ red
 */
function velocityToColor(v: number | undefined | null): string {
  if (v == null) return '#3b82f6';
  const abs = Math.abs(v);
  if (abs < 0.5)  return rgbStr(lerp(34, 234, abs / 0.5), lerp(197, 179, abs / 0.5), lerp(94, 8, abs / 0.5));
  if (abs < 1.5)  return rgbStr(lerp(234, 239, (abs - 0.5) / 1), lerp(179, 68, (abs - 0.5) / 1), lerp(8, 68, (abs - 0.5) / 1));
  return '#ef4444';
}

// ── Component ────────────────────────────────────────────────
const NetworkCanvas: React.FC<NetworkCanvasProps> = ({
  junctions,
  reservoirs,
  tanks,
  pipes,
  pumps,
  valves,
  coords,
  vertices,
  nodeResults,
  linkResults,
  selectedElement,
  activeTool,
  showLabels,
  showResults,
  pipeStartNode,
  onSelect,
  onAddNode,
  onAddPipe,
  onMoveNode,
  setPipeStartNode,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // ── ViewBox state ──────────────────────────────────────────
  const [vb, setVb] = useState({ x: -50, y: -50, w: 1200, h: 700 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [dragNode, setDragNode] = useState<string | null>(null);
  const [mouseWorld, setMouseWorld] = useState({ x: 0, y: 0 });

  // ── Defensive: ensure arrays are never undefined ────────────
  const safeCoords = coords ?? [];
  const safeNodeResults = nodeResults ?? [];
  const safeLinkResults = linkResults ?? [];
  const safeJunctions = junctions ?? [];
  const safeReservoirs = reservoirs ?? [];
  const safeTanks = tanks ?? [];
  const safePipes = pipes ?? [];
  const safePumps = pumps ?? [];
  const safeValves = valves ?? [];
  const safeVertices = vertices ?? [];

  // ── Coord lookup ───────────────────────────────────────────
  const coordMap = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    safeCoords.forEach((c) => m.set(c.id, { x: c.x, y: c.y }));
    return m;
  }, [safeCoords]);

  const getCoord = useCallback(
    (id: string) => coordMap.get(id) ?? { x: 0, y: 0 },
    [coordMap],
  );

  // ── Result lookup ──────────────────────────────────────────
  const nodeResMap = useMemo(() => {
    const m = new Map<string, NodeResult>();
    safeNodeResults.forEach((nr) => m.set(nr.id, nr));
    return m;
  }, [safeNodeResults]);

  const linkResMap = useMemo(() => {
    const m = new Map<string, LinkResult>();
    linkResults.forEach((lr) => m.set(lr.id, lr));
    return m;
  }, [linkResults]);

  const hasResults = nodeResults.length > 0;

  // ── Vertex lookup ──────────────────────────────────────────
  const vertexMap = useMemo(() => {
    const m = new Map<string, { x: number; y: number }[]>();
    vertices.forEach((v) => {
      if (!m.has(v.linkId)) m.set(v.linkId, []);
      m.get(v.linkId)!.push({ x: v.x, y: v.y });
    });
    return m;
  }, [vertices]);

  // ── SVG coordinate conversion ──────────────────────────────
  const svgToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const scaleX = vb.w / rect.width;
      const scaleY = vb.h / rect.height;
      return {
        x: vb.x + (clientX - rect.left) * scaleX,
        y: vb.y + (clientY - rect.top) * scaleY,
      };
    },
    [vb],
  );

  // ── Auto-fit on first render / coord changes ──────────────
  useEffect(() => {
    if (coords.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    coords.forEach((c) => {
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x > maxX) maxX = c.x;
      if (c.y > maxY) maxY = c.y;
    });
    const w = maxX - minX || 200;
    const h = maxY - minY || 200;
    setVb({
      x: minX - PADDING,
      y: minY - PADDING,
      w: w + PADDING * 2,
      h: h + PADDING * 2,
    });
  }, [coords]);

  // ── Find node near point ───────────────────────────────────
  const findNodeNear = useCallback(
    (wx: number, wy: number, threshold = 12) => {
      let best: string | null = null;
      let bestDist = threshold;
      // scale threshold by viewBox
      const svg = svgRef.current;
      if (svg) {
        const rect = svg.getBoundingClientRect();
        const scale = vb.w / rect.width;
        bestDist = threshold * scale;
      }
      const allNodes = [
        ...junctions.map((j) => j.id),
        ...reservoirs.map((r) => r.id),
        ...tanks.map((t) => t.id),
      ];
      allNodes.forEach((id) => {
        const c = coordMap.get(id);
        if (!c) return;
        const d = Math.hypot(c.x - wx, c.y - wy);
        if (d < bestDist) {
          bestDist = d;
          best = id;
        }
      });
      return best;
    },
    [junctions, reservoirs, tanks, coordMap, vb],
  );

  // ── Find link near point ───────────────────────────────────
  const findLinkNear = useCallback(
    (wx: number, wy: number, threshold = 8) => {
      const svg = svgRef.current;
      let maxDist = threshold;
      if (svg) {
        const rect = svg.getBoundingClientRect();
        maxDist = threshold * (vb.w / rect.width);
      }

      const allLinks: { id: string; type: SelectedElement['type']; n1: string; n2: string }[] = [
        ...pipes.map((p) => ({ id: p.id, type: 'pipe' as const, n1: p.node1, n2: p.node2 })),
        ...pumps.map((b) => ({ id: b.id, type: 'pump' as const, n1: b.node1, n2: b.node2 })),
        ...valves.map((v) => ({ id: v.id, type: 'valve' as const, n1: v.node1, n2: v.node2 })),
      ];

      let best: { type: SelectedElement['type']; id: string } | null = null;
      let bestDist = maxDist;

      allLinks.forEach((link) => {
        const c1 = coordMap.get(link.n1);
        const c2 = coordMap.get(link.n2);
        if (!c1 || !c2) return;
        // Point-to-segment distance
        const dx = c2.x - c1.x;
        const dy = c2.y - c1.y;
        const lenSq = dx * dx + dy * dy;
        let t = lenSq === 0 ? 0 : ((wx - c1.x) * dx + (wy - c1.y) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const px = c1.x + t * dx;
        const py = c1.y + t * dy;
        const d = Math.hypot(wx - px, wy - py);
        if (d < bestDist) {
          bestDist = d;
          best = { type: link.type, id: link.id };
        }
      });
      return best;
    },
    [pipes, pumps, valves, coordMap, vb],
  );

  // Determine node type helper
  const nodeType = useCallback(
    (id: string): SelectedElement['type'] | null => {
      if (junctions.some((j) => j.id === id)) return 'junction';
      if (reservoirs.some((r) => r.id === id)) return 'reservoir';
      if (tanks.some((t) => t.id === id)) return 'tank';
      return null;
    },
    [junctions, reservoirs, tanks],
  );

  // ── Mouse handlers ─────────────────────────────────────────
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.15 : 1 / 1.15;
      const { x: wx, y: wy } = svgToWorld(e.clientX, e.clientY);
      setVb((prev) => {
        const nw = Math.max(prev.w * factor, prev.w * MIN_ZOOM);
        const nh = Math.max(prev.h * factor, prev.h * MIN_ZOOM);
        if (nw / prev.w > MAX_ZOOM || nh / prev.h > MAX_ZOOM) return prev;
        return {
          x: wx - (wx - prev.x) * (nw / prev.w),
          y: wy - (wy - prev.y) * (nh / prev.h),
          w: nw,
          h: nh,
        };
      });
    },
    [svgToWorld],
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      const { x: wx, y: wy } = svgToWorld(e.clientX, e.clientY);

      const isNodeTool = activeTool === 'junction' || activeTool === 'reservoir' || activeTool === 'tank';
      const isLinkTool = activeTool === 'pipe' || activeTool === 'pump' || activeTool === 'valve';

      // Hit test: node first, then link
      const hitNode = findNodeNear(wx, wy);
      const hitLink = hitNode ? null : findLinkNear(wx, wy);

      if (activeTool === 'select') {
        if (hitNode) {
          const t = nodeType(hitNode);
          if (t) onSelect({ type: t, id: hitNode });
          setDragNode(hitNode);
        } else if (hitLink) {
          onSelect(hitLink);
        } else {
          onSelect(null);
          // Start panning
          setIsPanning(true);
          setPanStart({ x: e.clientX, y: e.clientY });
        }
        return;
      }

      if (isNodeTool) {
        if (!hitNode) {
          onAddNode(activeTool as 'junction' | 'reservoir' | 'tank', wx, wy);
        }
        return;
      }

      if (isLinkTool) {
        if (hitNode) {
          if (!pipeStartNode) {
            setPipeStartNode(hitNode);
          } else if (hitNode !== pipeStartNode) {
            onAddPipe(activeTool as 'pipe' | 'pump' | 'valve', pipeStartNode, hitNode);
            setPipeStartNode(null);
          }
        }
        return;
      }
    },
    [activeTool, svgToWorld, findNodeNear, findLinkNear, nodeType, onSelect, onAddNode, onAddPipe, pipeStartNode, setPipeStartNode],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const { x: wx, y: wy } = svgToWorld(e.clientX, e.clientY);
      setMouseWorld({ x: wx, y: wy });

      if (isPanning) {
        const svg = svgRef.current;
        if (!svg) return;
        const rect = svg.getBoundingClientRect();
        const dx = (e.clientX - panStart.x) * (vb.w / rect.width);
        const dy = (e.clientY - panStart.y) * (vb.h / rect.height);
        setVb((prev) => ({ ...prev, x: prev.x - dx, y: prev.y - dy }));
        setPanStart({ x: e.clientX, y: e.clientY });
        return;
      }

      if (dragNode) {
        onMoveNode(dragNode, wx, wy);
      }
    },
    [isPanning, panStart, vb, svgToWorld, dragNode, onMoveNode],
  );

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
    setDragNode(null);
  }, []);

  // ── Selection helpers ──────────────────────────────────────
  const isSel = useCallback(
    (type: SelectedElement['type'], id: string) =>
      selectedElement?.type === type && selectedElement?.id === id,
    [selectedElement],
  );

  // ── Grid rendering ─────────────────────────────────────────
  const gridLines = useMemo(() => {
    const lines: React.ReactNode[] = [];
    const step = GRID_STEP;
    const startX = Math.floor(vb.x / step) * step;
    const startY = Math.floor(vb.y / step) * step;
    const endX = vb.x + vb.w;
    const endY = vb.y + vb.h;
    for (let x = startX; x <= endX; x += step) {
      lines.push(
        <line
          key={`gx${x}`}
          x1={x} y1={vb.y} x2={x} y2={vb.y + vb.h}
          stroke="currentColor"
          strokeOpacity={0.05}
          strokeWidth={vb.w / 1200}
        />,
      );
    }
    for (let y = startY; y <= endY; y += step) {
      lines.push(
        <line
          key={`gy${y}`}
          x1={vb.x} y1={y} x2={vb.x + vb.w} y2={y}
          stroke="currentColor"
          strokeOpacity={0.05}
          strokeWidth={vb.h / 700}
        />,
      );
    }
    return lines;
  }, [vb]);

  // ── Link rendering helper ─────────────────────────────────
  const renderLink = useCallback(
    (
      id: string,
      n1: string,
      n2: string,
      baseColor: string,
      strokeW: number,
      dash?: string,
      type: SelectedElement['type'] = 'pipe',
    ) => {
      const c1 = getCoord(n1);
      const c2 = getCoord(n2);
      const verts = vertexMap.get(id);
      const selected = isSel(type, id);
      const lr = linkResMap.get(id);

      let color = baseColor;
      if (hasResults && showResults && lr) {
        color = velocityToColor(lr.velocity);
      }

      const sw = selected ? strokeW + 2 : strokeW;
      const scale = Math.max(vb.w, vb.h) / 1000;

      if (verts && verts.length > 0) {
        const pts = [c1, ...verts, c2].map((p) => `${p.x},${p.y}`).join(' ');
        return (
          <polyline
            key={id}
            points={pts}
            fill="none"
            stroke={color}
            strokeWidth={sw * scale}
            strokeDasharray={dash}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={selected ? 1 : 0.85}
            className="cursor-pointer"
          />
        );
      }

      return (
        <line
          key={id}
          x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y}
          stroke={color}
          strokeWidth={sw * scale}
          strokeDasharray={dash}
          strokeLinecap="round"
          opacity={selected ? 1 : 0.85}
          className="cursor-pointer"
        />
      );
    },
    [getCoord, vertexMap, isSel, linkResMap, hasResults, showResults, vb],
  );

  // ── Node rendering helper ─────────────────────────────────
  const renderNode = useCallback(
    (
      id: string,
      type: SelectedElement['type'],
      baseColor: string,
      radius: number,
      shape: 'circle' | 'diamond' | 'square' = 'circle',
    ) => {
      const c = getCoord(id);
      const selected = isSel(type, id);
      const nr = nodeResMap.get(id);
      const scale = Math.max(vb.w, vb.h) / 1000;
      const r = (selected ? radius + 2 : radius) * scale;

      let fill = baseColor;
      if (hasResults && showResults && nr) {
        fill = pressureToColor(nr.pressure);
      }

      const strokeProps = selected
        ? { stroke: '#ffffff', strokeWidth: 2 * scale }
        : { stroke: 'none', strokeWidth: 0 };

      if (shape === 'diamond') {
        const d = r * 1.2;
        return (
          <polygon
            key={id}
            points={`${c.x},${c.y - d} ${c.x + d},${c.y} ${c.x},${c.y + d} ${c.x - d},${c.y}`}
            fill={fill}
            {...strokeProps}
            className="cursor-pointer"
          />
        );
      }
      if (shape === 'square') {
        return (
          <rect
            key={id}
            x={c.x - r}
            y={c.y - r}
            width={r * 2}
            height={r * 2}
            rx={2 * scale}
            fill={fill}
            {...strokeProps}
            className="cursor-pointer"
          />
        );
      }
      return (
        <circle
          key={id}
          cx={c.x}
          cy={c.y}
          r={r}
          fill={fill}
          {...strokeProps}
          className="cursor-pointer"
        />
      );
    },
    [getCoord, isSel, nodeResMap, hasResults, showResults, vb],
  );

  // ── Label rendering ────────────────────────────────────────
  const renderLabel = useCallback(
    (id: string, isNode: boolean) => {
      const c = isNode ? getCoord(id) : null;
      if (isNode && c) {
        const nr = nodeResMap.get(id);
        const scale = Math.max(vb.w, vb.h) / 1000;
        const text =
          showResults && nr
            ? `${nr.pressure?.toFixed(1) ?? '—'} mca`
            : id;
        return (
          <text
            key={`lbl-${id}`}
            x={c.x + 10 * scale}
            y={c.y - 8 * scale}
            fontSize={10 * scale}
            fontFamily="monospace"
            fill="currentColor"
            fillOpacity={0.7}
          >
            {text}
          </text>
        );
      }

      // Link label: midpoint
      const link = [...pipes, ...pumps, ...valves].find((l) => l.id === id);
      if (!link) return null;
      const c1 = getCoord((link as any).node1);
      const c2 = getCoord((link as any).node2);
      const mx = (c1.x + c2.x) / 2;
      const my = (c1.y + c2.y) / 2;
      const lr = linkResMap.get(id);
      const scale = Math.max(vb.w, vb.h) / 1000;
      const text =
        showResults && lr
          ? `${lr.flow?.toFixed(2) ?? '—'} L/s`
          : id;
      return (
        <text
          key={`lbl-${id}`}
          x={mx}
          y={my - 6 * scale}
          fontSize={9 * scale}
          fontFamily="monospace"
          fill="currentColor"
          fillOpacity={0.6}
          textAnchor="middle"
        >
          {text}
        </text>
      );
    },
    [getCoord, nodeResMap, linkResMap, showResults, pipes, pumps, valves, vb],
  );

  // ── Temporary pipe line ────────────────────────────────────
  const tempPipeLine = useMemo(() => {
    if (!pipeStartNode) return null;
    const c = getCoord(pipeStartNode);
    const scale = Math.max(vb.w, vb.h) / 1000;
    return (
      <line
        x1={c.x}
        y1={c.y}
        x2={mouseWorld.x}
        y2={mouseWorld.y}
        stroke="#f59e0b"
        strokeWidth={2 * scale}
        strokeDasharray={`${6 * scale} ${4 * scale}`}
        opacity={0.7}
      />
    );
  }, [pipeStartNode, getCoord, mouseWorld, vb]);

  // ── Cursor style ───────────────────────────────────────────
  const cursorClass = useMemo(() => {
    if (dragNode) return 'cursor-grabbing';
    if (isPanning) return 'cursor-grabbing';
    if (activeTool === 'select') return 'cursor-default';
    if (['junction', 'reservoir', 'tank'].includes(activeTool)) return 'cursor-crosshair';
    if (['pipe', 'pump', 'valve'].includes(activeTool)) return 'cursor-crosshair';
    return 'cursor-default';
  }, [activeTool, dragNode, isPanning]);

  // ── Render ─────────────────────────────────────────────────
  return (
    <div
      ref={containerRef}
      className={`relative flex-1 overflow-hidden bg-background ${cursorClass}`}
    >
      <svg
        ref={svgRef}
        className="h-full w-full"
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {/* Layer 1: Grid */}
        <g>{gridLines}</g>

        {/* Layer 2: Links */}
        <g>
          {pipes.map((p) =>
            renderLink(p.id, p.node1, p.node2, '#3b82f6', 3, undefined, 'pipe'),
          )}
          {pumps.map((b) => {
            const scale = Math.max(vb.w, vb.h) / 1000;
            return renderLink(
              b.id, b.node1, b.node2, '#eab308', 4,
              `${8 * scale} ${4 * scale}`, 'pump',
            );
          })}
          {valves.map((v) =>
            renderLink(v.id, v.node1, v.node2, '#a855f7', 3, undefined, 'valve'),
          )}
        </g>

        {/* Temp pipe drawing line */}
        {tempPipeLine}

        {/* Layer 3: Nodes */}
        <g>
          {junctions.map((j) =>
            renderNode(j.id, 'junction', '#3b82f6', NODE_R, 'circle'),
          )}
          {reservoirs.map((r) =>
            renderNode(r.id, 'reservoir', '#22c55e', RES_R, 'diamond'),
          )}
          {tanks.map((t) =>
            renderNode(t.id, 'tank', '#06b6d4', TANK_R, 'square'),
          )}
        </g>

        {/* Layer 4: Labels */}
        {showLabels && (
          <g>
            {junctions.map((j) => renderLabel(j.id, true))}
            {reservoirs.map((r) => renderLabel(r.id, true))}
            {tanks.map((t) => renderLabel(t.id, true))}
            {pipes.map((p) => renderLabel(p.id, false))}
            {pumps.map((b) => renderLabel(b.id, false))}
            {valves.map((v) => renderLabel(v.id, false))}
          </g>
        )}
      </svg>

      {/* Coordinate display (bottom left overlay) */}
      <div className="absolute bottom-1 left-1 rounded bg-background/80 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground backdrop-blur">
        X: {mouseWorld.x.toFixed(0)} &nbsp; Y: {mouseWorld.y.toFixed(0)}
      </div>

      {/* Drawing tool hint */}
      {pipeStartNode && (
        <div className="absolute left-1/2 top-2 -translate-x-1/2 rounded bg-yellow-500/90 px-2 py-0.5 font-mono text-[10px] text-black">
          Clique no no de destino para criar o trecho &mdash; ESC para cancelar
        </div>
      )}
    </div>
  );
};

export default NetworkCanvas;
