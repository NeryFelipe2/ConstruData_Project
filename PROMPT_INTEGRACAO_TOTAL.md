# PROMPT: Integracao Total ConstruData — Todos os Modulos Conversam

## PROBLEMA PRINCIPAL
Os modulos da plataforma ConstruData NAO conversam entre si. O usuario e obrigado a comecar SEMPRE pela importacao de dados (/importar) para que qualquer outra pagina funcione. Isso esta ERRADO.

**O que precisa acontecer:** O usuario pode entrar em QUALQUER pagina da plataforma e:
1. Se nao tem dados: ve um empty state bonito com botao "Carregar Demo" que popula dados automaticamente
2. Se tem dados: os dados fluem entre TODOS os modulos via `useProjectStore` (store global)
3. Qualquer alteracao em um modulo reflete imediatamente nos outros (via CustomEvent `project-state-changed`)

## CONTEXTO TECNICO

### Store Global: `src/store/useProjectStore.ts`
- Funcao `setDadosBrutos(dados)` — salva dados brutos no localStorage
- Funcao `processarCalculos()` — calcula hidraulica, quantitativos, custos
- Funcao `loadDemoProject()` — carrega 5 trechos demo SABESP Santos e auto-calcula
- Funcao `resetProject()` — limpa tudo
- Hook `useProjectStore()` — retorna `{ dadosBrutos, trechosCalculados, resumo, config, refresh }`
- Evento: `window.dispatchEvent(new CustomEvent('project-state-changed'))` quando estado muda

### Store Antigo: `src/lib/store.ts`
- Funcao `loadDemoData()` — carrega 5 trechos no store antigo (formato Trecho diferente)
- Funcao `getTrechos()` — le trechos do store antigo
- PROBLEMA: algumas paginas usam store antigo, outras usam useProjectStore. Precisam sincronizar.

### Rotas com 404: Verificar que TODAS estas rotas existem no App.tsx:
- `/edicao-trechos` (alias para EdicaoTrechos)
- `/cronograma-obras` (alias para CronogramaObras)
- `/motor-custos` (alias para MotorCustos)
- `/mapa` (alias para MapaInterativo)
- Todas as rotas /hydronetwork/* da sidebar
- Verificar vercel.json tem `"rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]`

## TAREFA 1: SINCRONIZAR OS DOIS STORES

### Problema
- `src/lib/store.ts` usa formato `{ montante, jusante, extensao, dn (mm), nomeRua, ... }`
- `src/store/useProjectStore.ts` usa formato `TrechoRede { montante, jusante, extensao, dn (metros), nomeRua, coordX, coordY, ... }`
- Paginas que usam store antigo: RedeEsgoto, CronogramaPage (redirect), ProducaoPage, PerfilLongitudinal, OrcamentoPage, MedicaoPage
- Paginas que usam useProjectStore: EdicaoTrechos, CronogramaObras, MapaInterativo, DimensionamentoTubulacao, RDOUnificado

### Solucao
Adicionar sync bidirecional no `useProjectStore.ts`:

```typescript
// Quando useProjectStore muda, atualizar store antigo
function syncToOldStore() {
  const { trechosCalculados } = state;
  if (trechosCalculados.length > 0) {
    // Converter TrechoCalculado para formato do store antigo
    const oldTrechos = trechosCalculados.map(t => ({
      montante: t.montante,
      jusante: t.jusante,
      extensao: t.extensao,
      dn: t.dn * 1000, // metros -> mm
      material: t.material,
      cotaTerrenoMontante: t.cotaTerrenoMontante,
      cotaTerrenoJusante: t.cotaTerrenoJusante,
      cotaFundoMontante: t.cotaFundoMontante,
      cotaFundoJusante: t.cotaFundoJusante,
      profundidade: t.profundidade,
      declividade: t.declividade,
      nomeRua: t.nomeRua,
      // ... campos calculados do TrechoCalculado
    }));
    // Salvar no store antigo
    import { setTrechos } from '@/lib/store';
    setTrechos(oldTrechos);
  }
}
```

Chamar `syncToOldStore()` dentro de `saveState()`.

### Arquivos a modificar:
- `src/store/useProjectStore.ts` — adicionar sync
- `src/lib/store.ts` — adicionar `setTrechos()` se nao existe

## TAREFA 2: EMPTY STATE UNIVERSAL

### Componente reutilizavel
Criar `src/components/EmptyProjectState.tsx`:
```tsx
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Droplets, Upload, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { loadDemoProject } from '@/store/useProjectStore';
import { toast } from 'sonner';

interface Props {
  title?: string;
  description?: string;
}

export function EmptyProjectState({ title = 'Sem dados importados', description }: Props) {
  const navigate = useNavigate();
  return (
    <Card className="card-3d">
      <CardContent className="py-12 text-center space-y-4">
        <Droplets className="w-12 h-12 text-primary/30 mx-auto" />
        <h3 className="font-mono text-lg font-bold">{title}</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          {description || 'Importe seus dados ou carregue o projeto demo para comecar.'}
        </p>
        <div className="flex gap-3 justify-center">
          <Button onClick={() => { loadDemoProject(); toast.success('Demo SABESP carregado — 5 trechos Santos'); }} className="gap-2">
            <Play className="w-4 h-4" /> Carregar Demo
          </Button>
          <Button variant="outline" onClick={() => navigate('/importar')} className="gap-2">
            <Upload className="w-4 h-4" /> Importar Dados
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
```

### Usar em TODAS as paginas que bloqueiam
Substituir o empty state customizado de cada pagina pelo componente `<EmptyProjectState />`:

Paginas a modificar:
- `src/pages/EdicaoTrechos.tsx`
- `src/pages/PerfilLongitudinal.tsx`
- `src/pages/OrcamentoPage.tsx`
- `src/pages/ProducaoPage.tsx`
- `src/pages/MedicaoPage.tsx`
- `src/pages/MapaInterativo.tsx`
- `src/pages/CronogramaObras.tsx`
- `src/pages/DimensionamentoTubulacao.tsx` (tabs Rede e EPANET)
- `src/pages/RedeEsgoto.tsx` (ja tem demo, mas usar componente padrao)

## TAREFA 3: MODULOS CONVERSAM VIA EVENTBUS

### Problema
Quando o usuario edita um trecho no EdicaoTrechos, o CronogramaObras e o MapaInterativo NAO atualizam automaticamente.

### Solucao
O `eventBus` (`src/lib/engines/eventBus.ts`) ja existe. Adicionar listeners em cada pagina:

```typescript
// Em cada pagina que le dados:
useEffect(() => {
  const handler = () => { /* re-render */ };
  window.addEventListener('project-state-changed', handler);
  return () => window.removeEventListener('project-state-changed', handler);
}, []);
```

O hook `useProjectStore()` JA faz isso (linha 112-116 do useProjectStore.ts). Mas as paginas que usam o store antigo (`getTrechos()`) NAO escutam esse evento.

### Solucao para store antigo
Nas paginas que usam `getTrechos()` do store antigo, adicionar:
```typescript
const [, forceUpdate] = useState(0);
useEffect(() => {
  const handler = () => forceUpdate(n => n + 1);
  window.addEventListener('project-state-changed', handler);
  return () => window.removeEventListener('project-state-changed', handler);
}, []);
```

### Arquivos a modificar:
- Qualquer pagina que usa `getTrechos()` do store antigo
- Grep: `from '@/lib/store'` ou `from '../lib/store'`

## TAREFA 4: RDO PRECISA SER IGUAL AO RDOHYDRO

### Problema
O RDOUnificado foi reescrito baseado no RDOHydro mas pode ter problemas de import ou componentes faltantes.

### Verificar:
1. Build sem erros
2. Todos os imports resolvem (IntegrationDashboard, RDOExecutionForm, etc.)
3. Os 9 tabs funcionam
4. O welcome screen aparece quando nao tem RDOs
5. O botao "Carregar Exemplo" funciona

## TAREFA 5: VERIFICAR TODAS AS ROTAS

### Script de verificacao
Para CADA link na sidebar (`AppSidebar.tsx`), verificar que:
1. A rota existe no `App.tsx`
2. A pagina importada existe no `src/pages/`
3. A pagina renderiza sem crash (build OK)

### Sidebar links a verificar (grep `url:` em AppSidebar.tsx):
Comparar com `path=` em App.tsx. Adicionar qualquer rota faltante.

### Adicionar alias para todos os navigate() usados em paginas:
Grep `navigate('` em todos os arquivos. Para cada path, verificar que existe Route no App.tsx.

## TAREFA 6: VISUAL 3D E APRESENTACAO

### CSS (index.css) — Ja implementado:
- `--radius: 0.75rem` (cantos arredondados)
- Cards com sombra e elevacao no hover
- Glassmorphism (card-glass)
- Body font: Inter (mono para headings/data)
- Gradientes mesh, shimmer, glow
- Scrollbar customizado

### Landing Page (Index.tsx) — Ja implementado:
- Hero com gradient animado + formas geometricas flutuantes
- Preview card 3D com glassmorphism
- Cards de features com icones coloridos gradient
- Secao CTA com gradient
- Stats row no hero

### Dashboard — A MELHORAR:
- `src/pages/Dashboard.tsx` — usar stat-card e card-3d classes
- Cards do dashboard devem ter sombra e hover 3D
- Graficos devem ter background sutil

## ORDEM DE EXECUCAO

1. **Tarefa 1** — Sincronizar stores → build
2. **Tarefa 2** — EmptyProjectState universal → build
3. **Tarefa 3** — EventBus em todas as paginas → build
4. **Tarefa 4** — Verificar RDO → build
5. **Tarefa 5** — Verificar rotas → build
6. **Tarefa 6** — Visual 3D no Dashboard → build
7. **Commit + Push final**

## REGRAS
- Cada tarefa deve buildar sem erros
- NAO quebrar paginas que ja funcionam
- Usar `loadDemoProject()` para demo (NAO `loadDemoData()` do store antigo)
- Manter layout dark sidebar + light content
- Manter `--radius: 0.75rem` e classes 3D
- Testar que `/edicao-trechos`, `/cronograma-obras`, `/motor-custos`, `/mapa` funcionam
- RDO deve ter 9 tabs igual RDOHydro + Medicao + Curva S
