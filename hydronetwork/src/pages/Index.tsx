import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Droplets, ArrowRight, Upload, Calculator, Map,
  BarChart3, Calendar, DollarSign, FileSpreadsheet, Globe
} from 'lucide-react';

const features = [
  { icon: Upload, title: 'Importação Multi-formato', desc: 'DXF, CSV, dados de exemplo — tudo no navegador' },
  { icon: Droplets, title: 'Rede de Esgoto', desc: 'Validação conforme ABNT NBR 9649 e SABESP' },
  { icon: Calculator, title: 'Quantitativos Automáticos', desc: 'Escavação, reaterro, lastro, envoltório, pavimentação' },
  { icon: DollarSign, title: 'Orçamento com BDI', desc: 'Custos unitários configuráveis, BDI TCU' },
  { icon: Calendar, title: 'Cronograma', desc: 'Prazos por trecho, produtividade por equipe' },
  { icon: Map, title: 'Mapa Interativo', desc: 'Leaflet com PVs, trechos e export GeoJSON/SHP' },
  { icon: BarChart3, title: 'Gráficos', desc: 'Recharts com volumes, custos e prazos' },
  { icon: FileSpreadsheet, title: 'Exportação', desc: 'Excel editável, HTML dashboard, GeoJSON' },
];

const Index = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="sabesp-gradient absolute inset-0" />
        <div className="relative z-10 max-w-6xl mx-auto px-6 py-24 text-white">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="space-y-6"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-white/20 flex items-center justify-center">
                <Droplets className="w-7 h-7" />
              </div>
              <div>
                <h1 className="font-mono font-bold text-3xl md:text-4xl uppercase tracking-tight">
                  ConstruData
                </h1>
                <p className="font-mono text-sm text-white/70 uppercase tracking-widest">
                  Engenharia de Saneamento
                </p>
              </div>
            </div>

            <p className="max-w-2xl text-white/90 text-lg leading-relaxed">
              Plataforma completa e 100% online para engenharia de saneamento.
              Do levantamento topográfico ao cronograma — eliminando planilhas dispersas
              e softwares fragmentados.
            </p>

            <div className="flex flex-wrap gap-3">
              <Button
                size="lg"
                onClick={() => navigate('/dashboard')}
                className="bg-white text-foreground hover:bg-white/90 font-mono uppercase text-xs tracking-wider gap-2"
              >
                Acessar Plataforma <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => navigate('/importar')}
                className="border-white/30 text-white hover:bg-white/10 font-mono uppercase text-xs tracking-wider gap-2"
              >
                <Upload className="w-4 h-4" /> Importar Dados
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-6 py-16">
        <h2 className="font-mono font-bold text-xs uppercase tracking-widest text-muted-foreground mb-8">
          Funcionalidades
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card className="p-5 h-full hover:shadow-md transition-shadow group">
                <f.icon className="w-8 h-8 text-primary mb-3 group-hover:scale-110 transition-transform" />
                <h3 className="font-mono font-bold text-sm mb-1">{f.title}</h3>
                <p className="text-xs text-muted-foreground font-mono">{f.desc}</p>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Refs */}
      <section className="max-w-6xl mx-auto px-6 pb-16">
        <h2 className="font-mono font-bold text-xs uppercase tracking-widest text-muted-foreground mb-4">
          Baseado em
        </h2>
        <div className="flex flex-wrap gap-2">
          {['ABNT NBR 9649', 'ABNT NBR 12218', 'SABESP', 'SINAPI', 'SICRO', 'TCU', 'QEsg', 'QWater', 'QGIS', 'Leaflet'].map(tag => (
            <span key={tag} className="font-mono text-xs px-3 py-1 bg-muted/30 border border-border text-muted-foreground">
              {tag}
            </span>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-6 text-center">
        <p className="font-mono text-xs text-muted-foreground">
          ConstruData — Sistema Integrado de Engenharia SABESP © 2026
        </p>
      </footer>
    </div>
  );
};

export default Index;
