#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║  Cronograma CPM Vinculado a Trechos Reais                                    ║
║  ConstruData v17 — Cronograma de Obra com Engenharia Sanitária               ║
║                                                                              ║
║  Diferenças vs cronograma_cpm.py (genérico):                                 ║
║  - Tarefas são geradas AUTOMATICAMENTE dos trechos                           ║
║  - Cada trecho = 1 ou mais tarefas (escavação, assentamento, reaterro)       ║
║  - Dependências baseadas em sequência hidráulica                             ║
║  - Duração calculada por produtividade real (m/dia)                          ║
║  - Equipes vinculadas a frentes de serviço                                   ║
║  - Status de execução integrado                                              ║
║                                                                              ║
║  Autor: NeryFelipe · 2026                                                    ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import math
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple
from datetime import datetime, timedelta

# ── Configurações de Produtividade ────────────────────────────────────────────

# Produtividade por tipo de serviço (metros lineares por dia)
PRODUTIVIDADE = {
    "escavacao": {
        "prof_ate_1.5m": 80,    # m/dia com escavadeira
        "prof_ate_3m": 50,
        "prof_mais_3m": 30,
    },
    "assentamento_tubo": {
        "dn_ate_200mm": 60,
        "dn_ate_400mm": 40,
        "dn_mais_400mm": 25,
    },
    "reaterro": {
        "manual": 40,
        "mecanizado": 100,
    },
    "pavimentacao": {
        "concreto": 30,
        "asfalto": 50,
        "intertravada": 40,
    },
}

# Composição de equipes
EQUIPES_PADRAO = {
    "escavacao": {
        "nome": "Equipe de Escavação",
        "membros": [
            {"funcao": "Encarregado", "qtd": 1},
            {"funcao": "Operador de Escavadeira", "qtd": 1},
            {"funcao": "Servente", "qtd": 2},
        ],
    },
    "assentamento": {
        "nome": "Equipe de Assentamento",
        "membros": [
            {"funcao": "Encarregado", "qtd": 1},
            {"funcao": "Tubista", "qtd": 2},
            {"funcao": "Servente", "qtd": 3},
            {"funcao": "Ajudante", "qtd": 2},
        ],
    },
    "pavimentacao": {
        "nome": "Equipe de Pavimentação",
        "membros": [
            {"funcao": "Encarregado", "qtd": 1},
            {"funcao": "Pavimentador", "qtd": 2},
            {"funcao": "Servente", "qtd": 3},
        ],
    },
}


# ── Data Classes ──────────────────────────────────────────────────────────────


@dataclass
class TrechoInput:
    """Dados de entrada de um trecho."""
    id: str
    montante: str
    jusante: str
    extensao: float  # metros
    dn: int  # mm
    profundidade: float  # metros
    material: str = "PVC"
    status_exec: str = "pendente"  # pendente, em_andamento, concluido
    frente_servico: str = ""
    data_inicio_prevista: Optional[str] = None
    data_fim_prevista: Optional[str] = None
    metros_executados: float = 0.0
    percentual_concluido: float = 0.0


@dataclass
class TarefaCPM:
    """Tarefa do cronograma CPM vinculada a trecho(s)."""
    id: str
    nome: str
    trecho_ids: List[str] = field(default_factory=list)
    duracao_dias: float = 0.0
    inicio_mais_cedo: float = 0.0  # dias
    fim_mais_cedo: float = 0.0
    inicio_mais_tarde: float = 0.0
    fim_mais_tarde: float = 0.0
    folga_total: float = 0.0
    folga_livre: float = 0.0
    critica: bool = False
    predecessores: List[str] = field(default_factory=list)
    tipo_servico: str = ""  # escavacao, assentamento, reaterro, pavimentacao
    equipe: str = ""
    produtividade_m_dia: float = 0.0
    percentual_concluido: float = 0.0
    data_inicio_real: Optional[str] = None
    data_fim_real: Optional[str] = None


@dataclass
class CronogramaResult:
    """Resultado do cálculo do cronograma."""
    tarefas: List[TarefaCPM]
    duracao_total_dias: float
    caminho_critico: List[str]
    custo_total: float
    equipes_necessarias: Dict[str, int]
    marco_inicial: str
    marco_final: str
    alertas: List[str] = field(default_factory=list)


# ── Funções Auxiliares ────────────────────────────────────────────────────────


def calcular_produtividade(trecho: TrechoInput, tipo_servico: str) -> float:
    """Calcula produtividade baseada nas características do trecho."""
    if tipo_servico == "escavacao":
        if trecho.profundidade <= 1.5:
            return PRODUTIVIDADE["escavacao"]["prof_ate_1.5m"]
        elif trecho.profundidade <= 3.0:
            return PRODUTIVIDADE["escavacao"]["prof_ate_3m"]
        else:
            return PRODUTIVIDADE["escavacao"]["prof_mais_3m"]
    
    elif tipo_servico == "assentamento":
        if trecho.dn <= 200:
            return PRODUTIVIDADE["assentamento_tubo"]["dn_ate_200mm"]
        elif trecho.dn <= 400:
            return PRODUTIVIDADE["assentamento_tubo"]["dn_ate_400mm"]
        else:
            return PRODUTIVIDADE["assentamento_tubo"]["dn_mais_400mm"]
    
    elif tipo_servico == "reaterro":
        return PRODUTIVIDADE["reaterro"]["mecanizado"]
    
    elif tipo_servico == "pavimentacao":
        return PRODUTIVIDADE["pavimentacao"]["intertravada"]
    
    return 50.0  # default


def gerar_id_tarefa(trecho_id: str, tipo_servico: str) -> str:
    """Gera ID único para tarefa."""
    prefixos = {
        "escavacao": "ESC",
        "assentamento": "ASS",
        "reaterro": "REA",
        "pavimentacao": "PAV",
        "pv": "PV",
    }
    prefixo = prefixos.get(tipo_servico, "SRV")
    return f"{prefixo}-{trecho_id}"


# ── Gerador de Tarefas a partir de Trechos ────────────────────────────────────


def gerar_tarefas_trechos(
    trechos: List[TrechoInput],
    incluir_pvs: bool = True,
    considerar_sequencia_hidraulica: bool = True,
) -> List[TarefaCPM]:
    """
    Gera tarefas CPM automaticamente a partir dos trechos.
    
    Para cada trecho, gera:
    1. Escavação da vala
    2. Assentamento do tubo
    3. Reaterro
    4. Pavimentação (opcional)
    
    Se incluir_pvs=True, gera tarefa de execução de PVs.
    """
    tarefas = []
    
    # Mapear PVs únicos
    pvs = set()
    for t in trechos:
        pvs.add(t.montante)
        pvs.add(t.jusante)
    
    # Gerar tarefas de PVs
    if incluir_pvs:
        for pv in sorted(pvs):
            tarefa_pv = TarefaCPM(
                id=f"PV-{pv}",
                nome=f"Execução do PV {pv}",
                trecho_ids=[],
                duracao_dias=2.0,  # 2 dias por PV
                tipo_servico="pv",
                equipe=EQUIPES_PADRAO["escavacao"]["nome"],
                produtividade_m_dia=0,
            )
            tarefas.append(tarefa_pv)
    
    # Gerar tarefas por trecho
    for trecho in trechos:
        # 1. Escavação
        prod_esc = calcular_produtividade(trecho, "escavacao")
        duracao_esc = max(0.5, trecho.extensao / prod_esc)
        
        tarefas.append(TarefaCPM(
            id=gerar_id_tarefa(trecho.id, "escavacao"),
            nome=f"Escavação {trecho.montante}→{trecho.jusante}",
            trecho_ids=[trecho.id],
            duracao_dias=round(duracao_esc, 1),
            tipo_servico="escavacao",
            equipe=EQUIPES_PADRAO["escavacao"]["nome"],
            produtividade_m_dia=prod_esc,
            percentual_concluido=trecho.percentual_concluido * 0.3 if trecho.status_exec == "em_andamento" else 0,
        ))
        
        # 2. Assentamento
        prod_ass = calcular_produtividade(trecho, "assentamento")
        duracao_ass = max(0.5, trecho.extensao / prod_ass)
        
        tarefas.append(TarefaCPM(
            id=gerar_id_tarefa(trecho.id, "assentamento"),
            nome=f"Assentamento {trecho.montante}→{trecho.jusante} (DN{trecho.dn})",
            trecho_ids=[trecho.id],
            duracao_dias=round(duracao_ass, 1),
            tipo_servico="assentamento",
            equipe=EQUIPES_PADRAO["assentamento"]["nome"],
            produtividade_m_dia=prod_ass,
            percentual_concluido=trecho.percentual_concluido * 0.4 if trecho.status_exec == "em_andamento" else 0,
        ))
        
        # 3. Reaterro
        prod_rea = calcular_produtividade(trecho, "reaterro")
        duracao_rea = max(0.5, trecho.extensao / prod_rea)
        
        tarefas.append(TarefaCPM(
            id=gerar_id_tarefa(trecho.id, "reaterro"),
            nome=f"Reaterro {trecho.montante}→{trecho.jusante}",
            trecho_ids=[trecho.id],
            duracao_dias=round(duracao_rea, 1),
            tipo_servico="reaterro",
            equipe=EQUIPES_PADRAO["escavacao"]["nome"],
            produtividade_m_dia=prod_rea,
            percentual_concluido=trecho.percentual_concluido * 0.2 if trecho.status_exec == "em_andamento" else 0,
        ))
        
        # 4. Pavimentação (opcional, apenas se houver status de execução)
        if trecho.status_exec in ("em_andamento", "concluido"):
            prod_pav = calcular_produtividade(trecho, "pavimentacao")
            duracao_pav = max(0.5, trecho.extensao / prod_pav)
            
            tarefas.append(TarefaCPM(
                id=gerar_id_tarefa(trecho.id, "pavimentacao"),
                nome=f"Pavimentação {trecho.montante}→{trecho.jusante}",
                trecho_ids=[trecho.id],
                duracao_dias=round(duracao_pav, 1),
                tipo_servico="pavimentacao",
                equipe=EQUIPES_PADRAO["pavimentacao"]["nome"],
                produtividade_m_dia=prod_pav,
                percentual_concluido=trecho.percentual_concluido * 0.1 if trecho.status_exec == "em_andamento" else 0,
            ))
    
    return tarefas


# ── Construção de Dependências ───────────────────────────────────────────────


def construir_dependencias(
    tarefas: List[TarefaCPM],
    trechos: List[TrechoInput],
) -> List[TarefaCPM]:
    """
    Constrói dependências entre tarefas baseado em:
    1. Sequência lógica: escavação → assentamento → reaterro → pavimentação
    2. Sequência hidráulica: jusante de um = montante do próximo
    """
    # Indexar tarefas por ID e trecho
    tarefas_por_id = {t.id: t for t in tarefas}
    tarefas_por_trecho = defaultdict(list)
    for t in tarefas:
        for tid in t.trecho_ids:
            tarefas_por_trecho[tid].append(t)
    
    # Indexar trechos
    trechos_por_id = {t.id: t for t in trechos}
    
    # 1. Dependências dentro do mesmo trecho (FS - Finish to Start)
    for trecho_id, tarefas_trecho in tarefas_por_trecho.items():
        # Ordenar por tipo de serviço
        ordem_servico = ["escavacao", "assentamento", "reaterro", "pavimentacao"]
        tarefas_ordenadas = sorted(
            [t for t in tarefas_trecho if t.tipo_servico in ordem_servico],
            key=lambda x: ordem_servico.index(x.tipo_servico) if x.tipo_servico in ordem_servico else 99
        )
        
        # Criar dependências sequenciais
        for i in range(1, len(tarefas_ordenadas)):
            pred = tarefas_ordenadas[i - 1]
            succ = tarefas_ordenadas[i]
            succ.predecessores.append(pred.id)
    
    # 2. Dependências entre trechos (sequência hidráulica)
    # Encontrar trechos consecutivos (jusante de A = montante de B)
    for i, trecho_atual in enumerate(trechos):
        # Encontrar trechos que começam onde este termina
        for j, trecho_prox in enumerate(trechos):
            if i != j and trecho_atual.jusante == trecho_prox.montante:
                # O reaterro do trecho atual deve terminar antes da escavação do próximo
                tarefas_atual = [t for t in tarefas_por_trecho[trecho_atual.id] if t.tipo_servico == "reaterro"]
                tarefas_prox = [t for t in tarefas_por_trecho[trecho_prox.id] if t.tipo_servico == "escavacao"]
                
                for t_atual in tarefas_atual:
                    for t_prox in tarefas_prox:
                        if t_atual.id not in t_prox.predecessores:
                            t_prox.predecessores.append(t_atual.id)
    
    return tarefas


# ── Cálculo CPM ───────────────────────────────────────────────────────────────


def calcular_cpm(tarefas: List[TarefaCPM]) -> List[TarefaCPM]:
    """
    Calcula CPM (Critical Path Method) para as tarefas.
    
    Retorna tarefas com:
    - Início/fim mais cedo (forward pass)
    - Início/fim mais tarde (backward pass)
    - Folgas
    - Caminho crítico
    """
    # Indexar tarefas
    tarefas_por_id = {t.id: t for t in tarefas}
    
    # Forward pass (cálculo dos inícios/fins mais cedo)
    # Ordenar topologicamente
    visitados = set()
    ordenadas = []
    
    def visitar(tarefa_id: str):
        if tarefa_id in visitados:
            return
        visitados.add(tarefa_id)
        
        tarefa = tarefas_por_id.get(tarefa_id)
        if not tarefa:
            return
        
        for pred_id in tarefa.predecessores:
            visitar(pred_id)
        
        ordenadas.append(tarefa)
    
    for t in tarefas:
        visitar(t.id)
    
    # Calcular forward pass
    for tarefa in ordenadas:
        if not tarefa.predecessores:
            tarefa.inicio_mais_cedo = 0.0
        else:
            tarefa.inicio_mais_cedo = max(
                tarefas_por_id[pred_id].fim_mais_cedo
                for pred_id in tarefa.predecessores
                if pred_id in tarefas_por_id
            )
        
        tarefa.fim_mais_cedo = tarefa.inicio_mais_cedo + tarefa.duracao_dias
    
    # Duração total do projeto
    duracao_total = max(t.fim_mais_cedo for t in tarefas) if tarefas else 0.0
    
    # Backward pass (cálculo dos inícios/fins mais tarde)
    for tarefa in reversed(ordenadas):
        # Encontrar sucessores
        sucessores = [t for t in tarefas if tarefa.id in t.predecessores]
        
        if not sucessores:
            tarefa.fim_mais_tarde = duracao_total
        else:
            tarefa.fim_mais_tarde = min(
                t.inicio_mais_tarde for t in sucessores
            )
        
        tarefa.inicio_mais_tarde = tarefa.fim_mais_tarde - tarefa.duracao_dias
        
        # Calcular folgas
        tarefa.folga_total = tarefa.inicio_mais_tarde - tarefa.inicio_mais_cedo
        tarefa.folga_livre = max(0, tarefa.fim_mais_cedo - tarefa.inicio_mais_cedo)
        
        # Verificar se é crítica
        tarefa.critica = abs(tarefa.folga_total) < 0.01
    
    return tarefas


# ── Função Principal ──────────────────────────────────────────────────────────


def calcular_cronograma_trechos(
    trechos_raw: List[Dict[str, Any]],
    incluir_pvs: bool = True,
    data_inicio: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Calcula cronograma CPM vinculado a trechos reais.
    
    Args:
        trechos_raw: Lista de dicionários com dados dos trechos
        incluir_pvs: Incluir tarefas de execução de PVs
        data_inicio: Data de início da obra (YYYY-MM-DD)
    
    Returns:
        Dicionário com:
        - tarefas: lista de tarefas CPM
        - duracao_total_dias: duração total
        - caminho_critico: IDs das tarefas críticas
        - alertas: avisos sobre o cronograma
    """
    # Converter trechos raw para TrechoInput
    trechos = []
    for i, t in enumerate(trechos_raw):
        trecho = TrechoInput(
            id=t.get("id", f"T{i+1:03d}"),
            montante=t.get("montante", ""),
            jusante=t.get("jusante", ""),
            extensao=float(t.get("extensao", 0)),
            dn=int(t.get("dn", 200)),
            profundidade=float(t.get("profundidade", 1.0)),
            material=t.get("material", "PVC"),
            status_exec=t.get("statusExec", t.get("status_exec", "pendente")),
            frente_servico=t.get("frenteServico", t.get("frente_servico", "")),
            percentual_concluido=float(t.get("percentualConcluido", t.get("percentual_concluido", 0))),
        )
        trechos.append(trecho)
    
    # Gerar tarefas
    tarefas = gerar_tarefas_trechos(trechos, incluir_pvs=incluir_pvs)
    
    # Construir dependências
    tarefas = construir_dependencias(tarefas, trechos)
    
    # Calcular CPM
    tarefas = calcular_cpm(tarefas)
    
    # Identificar caminho crítico
    caminho_critico = [t.id for t in tarefas if t.critica]
    
    # Duração total
    duracao_total = max(t.fim_mais_cedo for t in tarefas) if tarefas else 0.0
    
    # Contar equipes necessárias
    equipes_necessarias = defaultdict(int)
    for t in tarefas:
        if t.equipe:
            equipes_necessarias[t.equipe] += 1
    
    # Gerar alertas
    alertas = []
    
    # Alertar se houver muitas tarefas críticas
    pct_criticas = len(caminho_critico) / len(tarefas) * 100 if tarefas else 0
    if pct_criticas > 50:
        alertas.append(f"Atenção: {pct_criticas:.0f}% das tarefas estão no caminho crítico")
    
    # Alertar sobre trechos sem sequência lógica
    montantes = {t.montante for t in trechos}
    jusantes = {t.jusante for t in trechos}
    pvs_sem_entrada = montantes - jusantes
    pvs_sem_saida = jusantes - montantes
    
    if len(pvs_sem_entrada) > 1:
        alertas.append(f"Múltiplos PVs iniciais: {', '.join(sorted(pvs_sem_entrada)[:5])}")
    
    # Converter para dicionário
    tarefas_dict = []
    for t in tarefas:
        tarefas_dict.append({
            "id": t.id,
            "nome": t.nome,
            "trecho_ids": t.trecho_ids,
            "duracao_dias": t.duracao_dias,
            "inicio_mais_cedo": round(t.inicio_mais_cedo, 2),
            "fim_mais_cedo": round(t.fim_mais_cedo, 2),
            "inicio_mais_tarde": round(t.inicio_mais_tarde, 2),
            "fim_mais_tarde": round(t.fim_mais_tarde, 2),
            "folga_total": round(t.folga_total, 2),
            "folga_livre": round(t.folga_livre, 2),
            "critica": t.critica,
            "predecessores": t.predecessores,
            "tipo_servico": t.tipo_servico,
            "equipe": t.equipe,
            "produtividade_m_dia": t.produtividade_m_dia,
            "percentual_concluido": round(t.percentual_concluido * 100, 1),
        })
    
    # Calcular datas reais se data_inicio fornecida
    if data_inicio:
        try:
            data_base = datetime.strptime(data_inicio, "%Y-%m-%d")
            for t in tarefas_dict:
                if t["inicio_mais_cedo"] >= 0:
                    data_inicio_tarefa = data_base + timedelta(days=int(t["inicio_mais_cedo"]))
                    data_fim_tarefa = data_base + timedelta(days=int(t["fim_mais_cedo"]))
                    t["data_inicio_prevista"] = data_inicio_tarefa.strftime("%Y-%m-%d")
                    t["data_fim_prevista"] = data_fim_tarefa.strftime("%Y-%m-%d")
        except Exception:
            pass
    
    return {
        "ok": True,
        "tarefas": tarefas_dict,
        "duracao_total_dias": round(duracao_total, 1),
        "caminho_critico": caminho_critico,
        "equipes_necessarias": dict(equipes_necessarias),
        "total_tarefas": len(tarefas),
        "total_trechos": len(trechos),
        "alertas": alertas,
        "marco_inicial": tarefas[0].id if tarefas else "",
        "marco_final": max(tarefas, key=lambda x: x.fim_mais_cedo).id if tarefas else "",
    }


# ── CLI Test ──────────────────────────────────────────────────────────────────


if __name__ == "__main__":
    # Teste com dados fictícios
    trechos_teste = [
        {"id": "T001", "montante": "PV-01", "jusante": "PV-02", "extensao": 50, "dn": 200, "profundidade": 1.5},
        {"id": "T002", "montante": "PV-02", "jusante": "PV-03", "extensao": 75, "dn": 200, "profundidade": 1.8},
        {"id": "T003", "montante": "PV-03", "jusante": "PV-04", "extensao": 60, "dn": 250, "profundidade": 2.0},
        {"id": "T004", "montante": "PV-04", "jusante": "PV-05", "extensao": 80, "dn": 250, "profundidade": 1.2},
    ]
    
    resultado = calcular_cronograma_trechos(trechos_teste, data_inicio="2026-03-20")
    
    print("=" * 70)
    print("📅 CRONOGRAMA CPM - TESTE")
    print("=" * 70)
    print(f"⏱️  Duração total: {resultado['duracao_total_dias']} dias")
    print(f"📋 Total tarefas: {resultado['total_tarefas']}")
    print(f"🔴 Caminho crítico: {len(resultado['caminho_critico'])} tarefas")
    print(f"👷 Equipes necessárias: {resultado['equipes_necessarias']}")
    
    if resultado["alertas"]:
        print("\n⚠️  Alertas:")
        for alerta in resultado["alertas"]:
            print(f"   - {alerta}")
    
    print("\n📋 Tarefas (primeiras 10):")
    for i, t in enumerate(resultado["tarefas"][:10]):
        status = "🔴" if t["critica"] else "⚪"
        print(f"   {status} {t['id']}: {t['nome'][:40]:<40} {t['duracao_dias']:>5} dias | "
              f"início: {t['inicio_mais_cedo']:>5} | fim: {t['fim_mais_cedo']:>5}")
    
    print("\n✅ Teste concluído!")
