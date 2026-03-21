/**
 * QGISToolbar — Barra de ferramentas GIS tipo QGIS para o MapaInterativo
 * 
 * Funcionalidades:
 * - Medição de distância
 * - Medição de área
 * - Seleção por polígono
 * - Seleção por raio/círculo
 * - Filtros por atributos
 * - Controle de camadas
 */
import { useState, useCallback, useRef } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import {
  Ruler, Circle, Square, Filter, Layers, Eye, EyeOff,
  Trash2, Check, X, MousePointer2, Target,
  ArrowUpDown, Maximize, Minimize, ZoomIn, ZoomOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type GISTool = 
  | 'select'
  | 'measure-distance'
  | 'measure-area'
  | 'select-polygon'
  | 'select-circle';

export interface GISToolbarProps {
  activeTool: GISTool | null;
  onToolChange: (tool: GISTool | null) => void;
  onMeasureComplete: (measurement: { type: 'distance' | 'area'; value: number; unit: string }) => void;
  onSelectionComplete: (coordinates: [number, number][]) => void;
  visibleLayers: string[];
  onLayerToggle: (layer: string) => void;
  layers: string[];
}

export function QGISToolbar({
  activeTool,
  onToolChange,
  onMeasureComplete,
  onSelectionComplete,
  visibleLayers,
  onLayerToggle,
  layers,
}: GISToolbarProps) {
  const [measurementPoints, setMeasurementPoints] = useState<[number, number][]>([]);
  const [selectionPoints, setSelectionPoints] = useState<[number, number][]>([]);
  const [circleCenter, setCircleCenter] = useState<[number, number] | null>(null);
  const [circleRadius, setCircleRadius] = useState<number>(0);
  const mapContainerRef = useRef<HTMLDivElement>(null);

  // Ferramentas principais
  const tools: { id: GISTool; label: string; icon: React.ReactNode; color: string }[] = [
    {
      id: 'select',
      label: 'Selecionar (S)',
      icon: <MousePointer2 className="h-4 w-4" />,
      color: 'bg-gray-500',
    },
    {
      id: 'measure-distance',
      label: 'Medir Distância (D)',
      icon: <ArrowUpDown className="h-4 w-4" />,
      color: 'bg-blue-500',
    },
    {
      id: 'measure-area',
      label: 'Medir Área (A)',
      icon: <Square className="h-4 w-4" />,
      color: 'bg-green-500',
    },
    {
      id: 'select-polygon',
      label: 'Selecionar Polígono (P)',
      icon: <Square className="h-4 w-4" />,
      color: 'bg-purple-500',
    },
    {
      id: 'select-circle',
      label: 'Selecionar Círculo (C)',
      icon: <Circle className="h-4 w-4" />,
      color: 'bg-orange-500',
    },
  ];

  // Calcular distância entre dois pontos (Haversine)
  const calculateDistance = useCallback((
    point1: [number, number],
    point2: [number, number]
  ): number => {
    const R = 6371000; // Raio da Terra em metros
    const dLat = ((point2[0] - point1[0]) * Math.PI) / 180;
    const dLon = ((point2[1] - point1[1]) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((point1[0] * Math.PI) / 180) *
        Math.cos((point2[0] * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }, []);

  // Calcular área de polígono (Shoelace formula)
  const calculateArea = useCallback((points: [number, number][]): number => {
    if (points.length < 3) return 0;
    
    let area = 0;
    const R = 6371000;
    
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length;
      const p1 = points[i];
      const p2 = points[j];
      
      area += (p2[1] - p1[1]) * (2 + Math.sin((p1[0] * Math.PI) / 180) + Math.sin((p2[0] * Math.PI) / 180));
    }
    
    return Math.abs(area * R * R / 2);
  }, []);

  // Finalizar medição
  const finishMeasurement = useCallback(() => {
    if (activeTool === 'measure-distance' && measurementPoints.length >= 2) {
      let totalDistance = 0;
      for (let i = 1; i < measurementPoints.length; i++) {
        totalDistance += calculateDistance(measurementPoints[i - 1], measurementPoints[i]);
      }
      onMeasureComplete({
        type: 'distance',
        value: totalDistance,
        unit: totalDistance >= 1000 ? 'km' : 'm',
      });
    } else if (activeTool === 'measure-area' && measurementPoints.length >= 3) {
      const area = calculateArea(measurementPoints);
      onMeasureComplete({
        type: 'area',
        value: area,
        unit: area >= 1000000 ? 'km²' : 'm²',
      });
    }
    
    setMeasurementPoints([]);
    onToolChange(null);
  }, [activeTool, measurementPoints, calculateDistance, calculateArea, onMeasureComplete, onToolChange]);

  // Finalizar seleção
  const finishSelection = useCallback(() => {
    if (selectionPoints.length >= 3) {
      onSelectionComplete(selectionPoints);
    }
    setSelectionPoints([]);
    setCircleCenter(null);
    setCircleRadius(0);
    onToolChange(null);
  }, [selectionPoints, onSelectionComplete, onToolChange]);

  // Cancelar operação
  const cancelOperation = useCallback(() => {
    setMeasurementPoints([]);
    setSelectionPoints([]);
    setCircleCenter(null);
    setCircleRadius(0);
    onToolChange(null);
  }, [onToolChange]);

  // Adicionar ponto de medição
  const addMeasurementPoint = useCallback((coord: [number, number]) => {
    setMeasurementPoints(prev => [...prev, coord]);
  }, []);

  // Adicionar ponto de seleção
  const addSelectionPoint = useCallback((coord: [number, number]) => {
    setSelectionPoints(prev => [...prev, coord]);
  }, []);

  // Definir centro do círculo
  const setCircleCenterPoint = useCallback((coord: [number, number]) => {
    setCircleCenter(coord);
  }, []);

  // Atualizar raio do círculo
  const updateCircleRadius = useCallback((coord: [number, number]) => {
    if (circleCenter) {
      const radius = calculateDistance(circleCenter, coord);
      setCircleRadius(radius);
    }
  }, [circleCenter, calculateDistance]);

  // Finalizar seleção por círculo
  const finishCircleSelection = useCallback(() => {
    if (circleCenter && circleRadius > 0) {
      // Gerar pontos aproximados do círculo para seleção
      const points: [number, number][] = [];
      const steps = 36;
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * 2 * Math.PI;
        const lat = circleCenter[0] + (circleRadius / 111320) * Math.cos(angle);
        const lng = circleCenter[1] + (circleRadius / (111320 * Math.cos((circleCenter[0] * Math.PI) / 180))) * Math.sin(angle);
        points.push([lat, lng]);
      }
      onSelectionComplete(points);
    }
    setCircleCenter(null);
    setCircleRadius(0);
    onToolChange(null);
  }, [circleCenter, circleRadius, onSelectionComplete, onToolChange]);

  // Atalhos de teclado
  useState(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelOperation();
      } else if (e.key === 'Enter') {
        if (activeTool === 'measure-distance' || activeTool === 'measure-area') {
          finishMeasurement();
        } else if (activeTool === 'select-polygon') {
          finishSelection();
        } else if (activeTool === 'select-circle') {
          finishCircleSelection();
        }
      } else if (e.key.toLowerCase() === 's') {
        onToolChange('select');
      } else if (e.key.toLowerCase() === 'd') {
        onToolChange('measure-distance');
      } else if (e.key.toLowerCase() === 'a') {
        onToolChange('measure-area');
      } else if (e.key.toLowerCase() === 'p') {
        onToolChange('select-polygon');
      } else if (e.key.toLowerCase() === 'c') {
        onToolChange('select-circle');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Calcular medição atual em tempo real
  const currentMeasurement = useMemo(() => {
    if (activeTool === 'measure-distance' && measurementPoints.length >= 2) {
      let total = 0;
      for (let i = 1; i < measurementPoints.length; i++) {
        total += calculateDistance(measurementPoints[i - 1], measurementPoints[i]);
      }
      return {
        value: total >= 1000 ? (total / 1000).toFixed(2) : total.toFixed(1),
        unit: total >= 1000 ? 'km' : 'm',
      };
    } else if (activeTool === 'measure-area' && measurementPoints.length >= 3) {
      const area = calculateArea(measurementPoints);
      return {
        value: area >= 1000000 ? (area / 1000000).toFixed(2) : area.toFixed(0),
        unit: area >= 1000000 ? 'km²' : 'm²',
      };
    } else if (activeTool === 'select-circle' && circleCenter && circleRadius > 0) {
      return {
        value: (Math.PI * circleRadius * circleRadius).toFixed(0),
        unit: 'm²',
      };
    }
    return null;
  }, [activeTool, measurementPoints, circleCenter, circleRadius, calculateDistance, calculateArea]);

  return (
    <TooltipProvider>
      <div className="absolute top-4 left-4 z-[1000] space-y-2">
        {/* Toolbar Principal */}
        <Card className="p-2 shadow-lg border-2">
          <CardContent className="p-2 space-y-2">
            <div className="text-xs font-semibold text-muted-foreground px-2 pb-1">
              Ferramentas GIS
            </div>
            
            {/* Ferramentas */}
            <div className="flex flex-col gap-1">
              {tools.map((tool) => (
                <Tooltip key={tool.id}>
                  <TooltipTrigger asChild>
                    <Button
                      variant={activeTool === tool.id ? 'default' : 'outline'}
                      size="sm"
                      className={cn(
                        'h-9 w-9 p-0',
                        activeTool === tool.id && 'ring-2 ring-offset-1',
                        activeTool === tool.id && tool.color.replace('bg-', 'ring-')
                      )}
                      onClick={() => onToolChange(activeTool === tool.id ? null : tool.id)}
                    >
                      {tool.icon}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{tool.label}</TooltipContent>
                </Tooltip>
              ))}
            </div>

            <Separator />

            {/* Controles de operação */}
            {(activeTool === 'measure-distance' || activeTool === 'measure-area') && (
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground px-2">
                  Pontos: {measurementPoints.length}
                </div>
                {currentMeasurement && (
                  <Badge variant="secondary" className="w-full justify-center font-mono">
                    {currentMeasurement.value} {currentMeasurement.unit}
                  </Badge>
                )}
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 h-7 text-xs"
                    onClick={finishMeasurement}
                    disabled={measurementPoints.length < 2}
                  >
                    <Check className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 h-7 text-xs"
                    onClick={cancelOperation}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            )}

            {(activeTool === 'select-polygon' || activeTool === 'select-circle') && (
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground px-2">
                  {activeTool === 'select-polygon' 
                    ? `Vértices: ${selectionPoints.length}`
                    : circleRadius > 0 
                      ? `Raio: ${circleRadius.toFixed(1)}m`
                      : 'Clique para centro'}
                </div>
                {currentMeasurement && (
                  <Badge variant="secondary" className="w-full justify-center font-mono">
                    {currentMeasurement.value} {currentMeasurement.unit}
                  </Badge>
                )}
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 h-7 text-xs"
                    onClick={activeTool === 'select-circle' ? finishCircleSelection : finishSelection}
                    disabled={activeTool === 'select-polygon' ? selectionPoints.length < 3 : circleRadius === 0}
                  >
                    <Check className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 h-7 text-xs"
                    onClick={cancelOperation}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Painel de Camadas */}
        <Card className="p-2 shadow-lg">
          <CardContent className="p-2 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground px-2">
              <Layers className="h-3 w-3" />
              Camadas
            </div>
            
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {layers.map((layer) => (
                <div
                  key={layer}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-muted/50 cursor-pointer"
                  onClick={() => onLayerToggle(layer)}
                >
                  <span className="text-xs truncate flex-1">{layer}</span>
                  {visibleLayers.includes(layer) ? (
                    <Eye className="h-3 w-3 text-green-500" />
                  ) : (
                    <EyeOff className="h-3 w-3 text-muted-foreground" />
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </TooltipProvider>
  );
}

export default QGISToolbar;
