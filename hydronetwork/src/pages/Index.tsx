import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import {
  Droplets, ArrowRight, Upload, Calculator, Map,
  BarChart3, Calendar, DollarSign, FileSpreadsheet, Globe,
  Layers, Shield, Zap, ChevronRight
} from 'lucide-react';

const features = [
  { icon: Upload, title: 'Importacao Multi-formato', desc: 'DXF, CSV, SHP, IFC, LandXML — tudo no navegador', color: 'from-blue-500 to-blue-600' },
  { icon: Droplets, title: 'Rede de Esgoto', desc: 'Manning, NBR 9649, SABESP, tensao trativa', color: 'from-cyan-500 to-cyan-600' },
  { icon: Calculator, title: 'Quantitativos Auto', desc: 'Escavacao, reaterro, lastro, envoltorio, pavimentacao', color: 'from-violet-500 to-violet-600' },
  { icon: DollarSign, title: 'Orcamento com BDI', desc: 'SINAPI/SICRO, BDI TCU, Curva ABC', color: 'from-emerald-500 to-emerald-600' },
  { icon: Calendar, title: 'Cronograma CPM', desc: 'Gantt interativo, drag-and-drop, LPS, milestones', color: 'from-orange-500 to-orange-600' },
  { icon: Map, title: 'Mapa Interativo', desc: 'Leaflet + PVs + trechos + export GeoJSON/SHP', color: 'from-teal-500 to-teal-600' },
  { icon: BarChart3, title: 'RDO Completo', desc: 'Diario de obra, medicoes, curva S, workflow', color: 'from-pink-500 to-pink-600' },
  { icon: FileSpreadsheet, title: 'Exportacao Pro', desc: 'Excel SABESP, MS Project, .INP EPANET', color: 'from-amber-500 to-amber-600' },
];

const stats = [
  { value: '66+', label: 'Modulos' },
  { value: '12', label: 'Engines' },
  { value: '100%', label: 'Browser' },
  { value: '0', label: 'Instalacao' },
];

const Index = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background overflow-hidden">
      {/* ═══ HERO ═══ */}
      <section className="relative min-h-[85vh] flex items-center">
        {/* Animated gradient background */}
        <div className="absolute inset-0 sabesp-gradient" />
        <div className="absolute inset-0 mesh-gradient" />

        {/* Floating geometric shapes */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <motion.div
            className="absolute w-96 h-96 rounded-full border border-white/5"
            style={{ top: '-10%', right: '-5%' }}
            animate={{ rotate: 360 }}
            transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
          />
          <motion.div
            className="absolute w-64 h-64 rounded-full border border-white/5"
            style={{ bottom: '10%', left: '-5%' }}
            animate={{ rotate: -360 }}
            transition={{ duration: 45, repeat: Infinity, ease: 'linear' }}
          />
          <motion.div
            className="absolute w-4 h-4 rounded-full bg-white/10"
            style={{ top: '20%', right: '20%' }}
            animate={{ y: [-10, 10, -10], opacity: [0.3, 0.8, 0.3] }}
            transition={{ duration: 4, repeat: Infinity }}
          />
          <motion.div
            className="absolute w-3 h-3 rounded-full bg-[#FF6B2C]/20"
            style={{ top: '60%', right: '30%' }}
            animate={{ y: [10, -10, 10], opacity: [0.2, 0.6, 0.2] }}
            transition={{ duration: 5, repeat: Infinity }}
          />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-6 py-20 w-full">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left column */}
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
              className="space-y-8"
            >
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-white/10 backdrop-blur-sm rounded-2xl flex items-center justify-center border border-white/10">
                  <Droplets className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h1 className="font-mono font-bold text-4xl md:text-5xl text-white tracking-tight">
                    ConstruData
                  </h1>
                  <p className="font-mono text-sm text-white/50 uppercase tracking-[4px]">
                    Saneamento
                  </p>
                </div>
              </div>

              <p className="text-white/80 text-lg md:text-xl leading-relaxed max-w-lg">
                Plataforma completa e <span className="text-white font-semibold">100% online</span> para
                engenharia de saneamento. Do levantamento topografico ao cronograma.
              </p>

              <div className="flex flex-wrap gap-3">
                <Button
                  size="lg"
                  onClick={() => navigate('/dashboard')}
                  className="bg-white text-[#10367D] hover:bg-white/90 font-semibold text-sm gap-2 rounded-xl shadow-lg shadow-white/20 hover:shadow-xl hover:shadow-white/30 transition-all hover:-translate-y-0.5"
                >
                  Acessar Plataforma <ArrowRight className="w-4 h-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => navigate('/importar')}
                  className="border-white/20 text-white hover:bg-white/10 backdrop-blur-sm text-sm gap-2 rounded-xl"
                >
                  <Upload className="w-4 h-4" /> Importar Dados
                </Button>
              </div>

              {/* Stats row */}
              <div className="flex gap-6 pt-4">
                {stats.map((s, i) => (
                  <motion.div
                    key={s.label}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 + i * 0.1 }}
                    className="text-center"
                  >
                    <div className="font-mono text-2xl font-bold text-white">{s.value}</div>
                    <div className="text-[10px] text-white/40 uppercase tracking-widest">{s.label}</div>
                  </motion.div>
                ))}
              </div>
            </motion.div>

            {/* Right column — 3D preview card */}
            <motion.div
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.3 }}
              className="hidden lg:block"
            >
              <div className="relative">
                {/* Glow behind card */}
                <div className="absolute -inset-4 bg-gradient-to-r from-[#10367D]/30 to-[#FF6B2C]/20 rounded-3xl blur-2xl" />
                <div className="relative card-glass rounded-2xl p-6 space-y-4">
                  <div className="flex items-center gap-3 text-white/60 text-xs font-mono">
                    <div className="flex gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-red-400/60" />
                      <div className="w-3 h-3 rounded-full bg-yellow-400/60" />
                      <div className="w-3 h-3 rounded-full bg-green-400/60" />
                    </div>
                    ConstruData v2.0
                  </div>
                  {/* Mock dashboard */}
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { label: 'Trechos', value: '286', color: 'bg-blue-500/20 text-blue-300' },
                      { label: 'Extensao', value: '4.2 km', color: 'bg-emerald-500/20 text-emerald-300' },
                      { label: 'Custo', value: 'R$ 2.1M', color: 'bg-orange-500/20 text-orange-300' },
                    ].map(item => (
                      <div key={item.label} className={`${item.color} rounded-lg p-3 text-center`}>
                        <div className="font-mono text-lg font-bold">{item.value}</div>
                        <div className="text-[9px] uppercase tracking-wider opacity-60">{item.label}</div>
                      </div>
                    ))}
                  </div>
                  {/* Mock bars */}
                  <div className="space-y-2">
                    {[85, 62, 45, 78].map((w, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="text-[9px] text-white/30 font-mono w-12">PV-{String(i + 1).padStart(2, '0')}</span>
                        <div className="flex-1 h-2 bg-white/5 rounded-full overflow-hidden">
                          <motion.div
                            className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full"
                            initial={{ width: 0 }}
                            animate={{ width: `${w}%` }}
                            transition={{ duration: 1, delay: 0.8 + i * 0.15 }}
                          />
                        </div>
                        <span className="text-[9px] text-white/40 font-mono w-8 text-right">{w}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bottom wave */}
        <div className="absolute bottom-0 left-0 right-0">
          <svg viewBox="0 0 1440 80" fill="none" className="w-full">
            <path d="M0 80V40C240 70 480 10 720 40C960 70 1200 10 1440 40V80H0Z" fill="hsl(var(--background))" />
          </svg>
        </div>
      </section>

      {/* ═══ FEATURES ═══ */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-12"
        >
          <h2 className="font-mono font-bold text-2xl md:text-3xl tracking-tight mb-3">
            Tudo em um so lugar
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            Do DXF ao cronograma SABESP — 66 modulos integrados sem instalar nada
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
            >
              <div className="card-3d p-5 h-full group">
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${f.color} flex items-center justify-center mb-4 shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                  <f.icon className="w-5 h-5 text-white" />
                </div>
                <h3 className="font-mono font-bold text-sm mb-1.5">{f.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ═══ NORMAS ═══ */}
      <section className="max-w-6xl mx-auto px-6 pb-20">
        <h2 className="section-label mb-6">Baseado em</h2>
        <div className="flex flex-wrap gap-2">
          {['ABNT NBR 9649', 'ABNT NBR 12218', 'SABESP NTS', 'SINAPI', 'SICRO', 'TCU BDI', 'QEsg', 'QWater', 'EPANET', 'QGIS', 'Leaflet'].map(tag => (
            <span key={tag} className="text-xs px-3 py-1.5 bg-muted/50 border border-border/50 text-muted-foreground rounded-full font-mono hover:bg-primary/5 hover:border-primary/20 transition-colors">
              {tag}
            </span>
          ))}
        </div>
      </section>

      {/* ═══ CTA ═══ */}
      <section className="max-w-6xl mx-auto px-6 pb-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="relative overflow-hidden rounded-2xl"
        >
          <div className="absolute inset-0 sabesp-gradient" />
          <div className="absolute inset-0 mesh-gradient" />
          <div className="relative z-10 p-12 text-center">
            <h2 className="font-mono font-bold text-2xl md:text-3xl text-white mb-4">
              Comece agora
            </h2>
            <p className="text-white/70 mb-8 max-w-md mx-auto">
              Sem instalacao, sem planilhas dispersas. Importe seus dados e comece a projetar.
            </p>
            <div className="flex gap-3 justify-center">
              <Button
                size="lg"
                onClick={() => navigate('/dashboard')}
                className="bg-white text-[#10367D] hover:bg-white/90 font-semibold rounded-xl shadow-lg hover:shadow-xl transition-all hover:-translate-y-0.5 gap-2"
              >
                Entrar <ChevronRight className="w-4 h-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => navigate('/importar')}
                className="border-white/20 text-white hover:bg-white/10 rounded-xl gap-2"
              >
                <Globe className="w-4 h-4" /> Demo
              </Button>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer className="border-t border-border/50 py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Droplets className="w-5 h-5 text-primary" />
            <span className="font-mono text-sm font-bold">ConstruData</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Sistema Integrado de Engenharia de Saneamento &copy; 2026
          </p>
          <div className="flex gap-4">
            {[
              { icon: Shield, label: 'Seguro' },
              { icon: Zap, label: 'Rapido' },
              { icon: Layers, label: '66 Modulos' },
            ].map(item => (
              <div key={item.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <item.icon className="w-3.5 h-3.5" />
                {item.label}
              </div>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Index;
