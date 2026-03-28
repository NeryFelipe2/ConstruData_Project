#!/usr/bin/env python3
"""
VERIFICAR_REDE.PY — Verificacao completa de redes de saneamento
ConstruData - HydroNetwork · FCN Construcoes e Saneamento

Opera sobre dados ja parseados (pvs, trechos) — nao precisa de AutoCAD.
Adaptado dos scripts verificar_redes.py, verificar_tubos.py,
verificar_dwg.py e verificar_tipo_rede.py do NS V5.

Quatro modos de verificacao:
  1. verificar_rede() — estrutura geral da rede (PVs, trechos, conectividade)
  2. verificar_tubos() — qualidade dos tubos (DN, material, declividade)
  3. verificar_dwg() — diagnostico do arquivo importado (contagem entidades)
  4. verificar_tipo_rede() — classificacao esgoto/agua
"""

from collections import Counter, defaultdict
from datetime import datetime
import math


# ══════════════════════════════════════════════════════════
# 1. VERIFICAR REDE (estrutura geral)
# ══════════════════════════════════════════════════════════

def verificar_rede(pvs: dict, trechos: list) -> dict:
    """
    Verifica estrutura geral da rede.

    Checks:
    - PVs isolados (sem trecho conectado)
    - Trechos orfaos (PV inexistente)
    - Componentes desconectados (ilhas)
    - PVs duplicados por proximidade
    - Trechos duplicados (mesmo PV ini/fim)
    """
    erros = []
    avisos = []
    info = []

    # Adjacencia
    adj = defaultdict(set)
    for i, tr in enumerate(trechos):
        pv_ini = tr.get("pv_ini", "")
        pv_fim = tr.get("pv_fim", "")
        if pv_ini:
            adj[pv_ini].add(i)
        if pv_fim:
            adj[pv_fim].add(i)

    # PVs isolados
    pvs_isolados = [nome for nome in pvs if nome not in adj]
    if pvs_isolados:
        avisos.append({
            "tipo": "PVS_ISOLADOS",
            "msg": f"{len(pvs_isolados)} PV(s) sem trecho conectado",
            "dados": pvs_isolados[:20],
        })

    # Trechos orfaos
    trechos_orfaos = []
    for i, tr in enumerate(trechos):
        pv_ini = tr.get("pv_ini", "")
        pv_fim = tr.get("pv_fim", "")
        orfao_ini = pv_ini and pv_ini not in pvs
        orfao_fim = pv_fim and pv_fim not in pvs
        if orfao_ini or orfao_fim:
            trechos_orfaos.append({
                "idx": i,
                "pv_ini": pv_ini,
                "pv_fim": pv_fim,
                "pv_ini_existe": pv_ini in pvs,
                "pv_fim_existe": pv_fim in pvs,
            })
    if trechos_orfaos:
        erros.append({
            "tipo": "TRECHOS_ORFAOS",
            "msg": f"{len(trechos_orfaos)} trecho(s) referencia PV inexistente",
            "dados": trechos_orfaos[:20],
        })

    # Trechos sem PV
    sem_pv = [i for i, tr in enumerate(trechos) if not tr.get("pv_ini") or not tr.get("pv_fim")]
    if sem_pv:
        erros.append({
            "tipo": "TRECHOS_SEM_PV",
            "msg": f"{len(sem_pv)} trecho(s) sem PV de inicio ou fim",
            "dados": sem_pv[:20],
        })

    # Componentes desconectados (BFS)
    visitados = set()
    n_componentes = 0
    componentes = []
    pvs_nomes = set(pvs.keys())

    for pv_start in pvs_nomes:
        if pv_start in visitados:
            continue
        n_componentes += 1
        fila = [pv_start]
        comp = set()
        while fila:
            pv = fila.pop()
            if pv in visitados:
                continue
            visitados.add(pv)
            comp.add(pv)
            for idx in adj.get(pv, []):
                tr = trechos[idx]
                viz = tr["pv_fim"] if tr["pv_ini"] == pv else tr["pv_ini"]
                if viz in pvs_nomes and viz not in visitados:
                    fila.append(viz)
        componentes.append(comp)

    if n_componentes > 1:
        avisos.append({
            "tipo": "REDE_DESCONECTADA",
            "msg": f"Rede possui {n_componentes} componentes desconectados",
            "dados": [{"componente": i+1, "n_pvs": len(c), "exemplo": list(c)[:3]}
                      for i, c in enumerate(sorted(componentes, key=len, reverse=True))],
        })

    # Trechos duplicados
    pares = Counter()
    for tr in trechos:
        par = tuple(sorted([tr.get("pv_ini",""), tr.get("pv_fim","")]))
        pares[par] += 1
    duplicados = {k: v for k, v in pares.items() if v > 1}
    if duplicados:
        avisos.append({
            "tipo": "TRECHOS_DUPLICADOS",
            "msg": f"{len(duplicados)} par(es) de PVs com trechos duplicados",
            "dados": [{"par": list(k), "qtd": v} for k, v in list(duplicados.items())[:10]],
        })

    # PVs muito proximos (< 0.5m)
    pvs_prox = []
    pvs_lista = [(n, p) for n, p in pvs.items() if p.get("x") and p.get("y")]
    for i in range(len(pvs_lista)):
        for j in range(i+1, min(i+50, len(pvs_lista))):
            n1, p1 = pvs_lista[i]
            n2, p2 = pvs_lista[j]
            dist = math.sqrt((p1["x"]-p2["x"])**2 + (p1["y"]-p2["y"])**2)
            if dist < 0.5:
                pvs_prox.append({"pv1": n1, "pv2": n2, "dist_m": round(dist, 3)})
    if pvs_prox:
        avisos.append({
            "tipo": "PVS_MUITO_PROXIMOS",
            "msg": f"{len(pvs_prox)} par(es) de PVs a menos de 0.5m (possivel duplicata)",
            "dados": pvs_prox[:10],
        })

    # Info geral
    ext_total = sum(t.get("ext_m", 0) for t in trechos)
    info.append({"n_pvs": len(pvs), "n_trechos": len(trechos),
                 "extensao_total_m": round(ext_total, 1), "n_componentes": n_componentes})

    return {
        "verificacao": "rede",
        "data": datetime.now().isoformat(),
        "status": "ERRO" if erros else ("AVISO" if avisos else "OK"),
        "erros": erros,
        "avisos": avisos,
        "info": info,
    }


# ══════════════════════════════════════════════════════════
# 2. VERIFICAR TUBOS (qualidade)
# ══════════════════════════════════════════════════════════

def verificar_tubos(pvs: dict, trechos: list) -> dict:
    """
    Verifica qualidade dos tubos.

    Checks:
    - DN invalido (0 ou negativo)
    - Material desconhecido
    - Declividade negativa (contra-fluxo)
    - Velocidade fora da faixa (< 0.6 ou > 5 m/s)
    - Tensao trativa abaixo do minimo (< 1.0 Pa, NBR 9649)
    - Extensao zero ou negativa
    - Profundidade excessiva (> 5m)
    """
    erros = []
    avisos = []
    stats = {"por_dn": Counter(), "por_material": Counter(), "por_tipo": Counter()}

    materiais_validos = {"PVC", "PEAD", "PE 80", "PE 100", "CONCRETO", "Ferro Fundido", "Cimento Amianto"}

    for i, tr in enumerate(trechos):
        dn = tr.get("dn_mm") or 0
        mat = tr.get("material", "")
        ext = tr.get("ext_m") or 0
        decl = tr.get("decl_mm") or 0
        v = tr.get("v_ms") or 0
        tau = tr.get("tau_pa") or 0
        prof = tr.get("prof_media") or 0
        label = f"T{i} {tr.get('pv_ini','?')}→{tr.get('pv_fim','?')}"

        stats["por_dn"][dn] += 1
        stats["por_material"][mat or "SEM_MATERIAL"] += 1
        stats["por_tipo"][tr.get("tipo", "?") or "?"] += 1

        if dn <= 0:
            erros.append({"tipo": "DN_INVALIDO", "trecho": label, "dn": dn})
        if mat and mat not in materiais_validos:
            avisos.append({"tipo": "MATERIAL_DESCONHECIDO", "trecho": label, "material": mat})
        if ext <= 0:
            erros.append({"tipo": "EXTENSAO_ZERO", "trecho": label, "ext_m": ext})
        if decl < 0:
            avisos.append({"tipo": "DECLIVIDADE_NEGATIVA", "trecho": label, "decl_mm": decl})
        if 0 < v < 0.6:
            avisos.append({"tipo": "VELOCIDADE_BAIXA", "trecho": label, "v_ms": v,
                           "msg": "Abaixo de 0.6 m/s (autolimpeza)"})
        if v > 5:
            erros.append({"tipo": "VELOCIDADE_ALTA", "trecho": label, "v_ms": v,
                          "msg": "Acima de 5 m/s"})
        if 0 < tau < 1.0:
            avisos.append({"tipo": "TENSAO_TRATIVA_BAIXA", "trecho": label, "tau_pa": tau,
                           "msg": "Abaixo de 1.0 Pa (NBR 9649)"})
        if prof > 5:
            avisos.append({"tipo": "PROFUNDIDADE_EXCESSIVA", "trecho": label, "prof_m": prof,
                           "msg": "Acima de 5m (escoramento especial)"})

    return {
        "verificacao": "tubos",
        "data": datetime.now().isoformat(),
        "status": "ERRO" if erros else ("AVISO" if avisos else "OK"),
        "n_erros": len(erros),
        "n_avisos": len(avisos),
        "erros": erros[:50],
        "avisos": avisos[:50],
        "estatisticas": {
            "por_dn": dict(sorted(stats["por_dn"].items())),
            "por_material": dict(stats["por_material"]),
            "por_tipo": dict(stats["por_tipo"]),
        },
    }


# ══════════════════════════════════════════════════════════
# 3. VERIFICAR DWG (diagnostico de importacao)
# ══════════════════════════════════════════════════════════

def verificar_dwg(pvs: dict, trechos: list, metadados: dict = None) -> dict:
    """
    Diagnostico do arquivo DWG/DXF importado.
    Verifica completude e qualidade dos dados extraidos.
    """
    metadados = metadados or {}
    problemas = []
    qualidade = 100  # score de 0-100

    # PVs sem coordenadas
    sem_coord = [n for n, p in pvs.items() if not p.get("x") or not p.get("y")]
    if sem_coord:
        problemas.append(f"{len(sem_coord)} PV(s) sem coordenadas X/Y")
        qualidade -= min(30, len(sem_coord) * 2)

    # PVs sem cota terreno
    sem_ct = [n for n, p in pvs.items() if not p.get("ct")]
    if sem_ct:
        problemas.append(f"{len(sem_ct)} PV(s) sem cota de terreno (CT)")
        qualidade -= min(20, len(sem_ct))

    # PVs sem cota fundo
    sem_cf = [n for n, p in pvs.items() if not p.get("cf")]
    if sem_cf:
        problemas.append(f"{len(sem_cf)} PV(s) sem cota de fundo (CF)")
        qualidade -= min(20, len(sem_cf))

    # Trechos sem DN
    sem_dn = [i for i, t in enumerate(trechos) if not t.get("dn_mm")]
    if sem_dn:
        problemas.append(f"{len(sem_dn)} trecho(s) sem DN")
        qualidade -= min(15, len(sem_dn))

    # Trechos sem material
    sem_mat = [i for i, t in enumerate(trechos) if not t.get("material")]
    if sem_mat:
        problemas.append(f"{len(sem_mat)} trecho(s) sem material")
        qualidade -= min(10, len(sem_mat))

    # Trechos sem extensao calculada
    sem_ext = [i for i, t in enumerate(trechos) if not t.get("ext_m") or t["ext_m"] <= 0]
    if sem_ext:
        problemas.append(f"{len(sem_ext)} trecho(s) sem extensao")
        qualidade -= min(15, len(sem_ext))

    qualidade = max(0, qualidade)

    if qualidade >= 80:
        classificacao = "BOM"
    elif qualidade >= 50:
        classificacao = "REGULAR"
    else:
        classificacao = "RUIM"

    # Contagem por tipo de entidade
    tipos_pv = Counter(p.get("tipo", "?") for p in pvs.values())
    tipos_tr = Counter(t.get("tipo", "?") for t in trechos)

    return {
        "verificacao": "dwg",
        "data": datetime.now().isoformat(),
        "qualidade_score": qualidade,
        "classificacao": classificacao,
        "arquivo": metadados.get("arquivo", ""),
        "formato": metadados.get("formato", ""),
        "resumo": {
            "n_pvs": len(pvs),
            "n_trechos": len(trechos),
            "extensao_total_m": round(sum(t.get("ext_m", 0) for t in trechos), 1),
            "tipos_pv": dict(tipos_pv),
            "tipos_trecho": dict(tipos_tr),
        },
        "problemas": problemas,
        "metadados": metadados,
    }


# ══════════════════════════════════════════════════════════
# 4. VERIFICAR TIPO DE REDE (esgoto/agua)
# ══════════════════════════════════════════════════════════

def verificar_tipo_rede(pvs: dict, trechos: list) -> dict:
    """
    Classifica automaticamente o tipo de rede (esgoto/agua).

    Heuristicas:
    - DN <= 200mm + gravidade → esgoto
    - DN >= 75mm + pressao → agua
    - Nome PV com "PV" → esgoto, "NE"/"NO" → agua
    - Declividade consistente → gravidade (esgoto)
    - Sem declividade + pressao alta → agua
    """
    esgoto_score = 0
    agua_score = 0

    # Por DN
    dns = [t.get("dn_mm", 0) for t in trechos if t.get("dn_mm")]
    if dns:
        dn_medio = sum(dns) / len(dns)
        dn_counter = Counter(dns)
        # DN 150-200 e forte indicador de esgoto
        if dn_counter.get(150, 0) + dn_counter.get(200, 0) > len(dns) * 0.5:
            esgoto_score += 30
        # DN 50-75 e indicador de agua
        if dn_counter.get(50, 0) + dn_counter.get(75, 0) > len(dns) * 0.3:
            agua_score += 30
        # DN variado (50-400) e indicador de agua
        if len(dn_counter) > 5:
            agua_score += 10

    # Por nomes dos PVs
    nomes_pv = list(pvs.keys())
    pv_count = sum(1 for n in nomes_pv if n.upper().startswith("PV"))
    ne_count = sum(1 for n in nomes_pv if n.upper().startswith(("NE", "NO", "RES", "ETA")))
    if pv_count > len(nomes_pv) * 0.5:
        esgoto_score += 20
    if ne_count > 0:
        agua_score += 20

    # Por declividade (esgoto tem decl consistente)
    decls = [t.get("decl_mm", 0) for t in trechos if t.get("decl_mm")]
    if decls:
        positivas = sum(1 for d in decls if d > 0)
        if positivas > len(decls) * 0.7:
            esgoto_score += 20

    # Por tipo ja definido nos dados
    tipos = Counter(t.get("tipo_rede") or t.get("tipo", "") for t in trechos)
    if tipos.get("esgoto", 0) > tipos.get("agua", 0):
        esgoto_score += 30
    elif tipos.get("agua", 0) > tipos.get("esgoto", 0):
        agua_score += 30

    # Classificacao
    if esgoto_score > agua_score:
        tipo_principal = "esgoto"
        confianca = min(100, esgoto_score)
    elif agua_score > esgoto_score:
        tipo_principal = "agua"
        confianca = min(100, agua_score)
    else:
        tipo_principal = "misto"
        confianca = 50

    # Por trecho
    por_trecho = Counter()
    for t in trechos:
        tipo = t.get("tipo_rede") or t.get("tipo", "indefinido") or "indefinido"
        por_trecho[tipo] += 1

    return {
        "verificacao": "tipo_rede",
        "data": datetime.now().isoformat(),
        "tipo_principal": tipo_principal,
        "confianca_pct": confianca,
        "scores": {"esgoto": esgoto_score, "agua": agua_score},
        "distribuicao": dict(por_trecho),
        "dns_encontrados": dict(sorted(Counter(dns).items())) if dns else {},
        "n_pvs": len(pvs),
        "n_trechos": len(trechos),
    }


# ══════════════════════════════════════════════════════════
# VERIFICACAO COMPLETA (executa todas)
# ══════════════════════════════════════════════════════════

def verificar_completo(pvs: dict, trechos: list, metadados: dict = None) -> dict:
    """Executa todas as verificacoes de uma vez."""
    return {
        "data": datetime.now().isoformat(),
        "plataforma": "ConstruData - HydroNetwork",
        "rede": verificar_rede(pvs, trechos),
        "tubos": verificar_tubos(pvs, trechos),
        "dwg": verificar_dwg(pvs, trechos, metadados),
        "tipo_rede": verificar_tipo_rede(pvs, trechos),
    }
