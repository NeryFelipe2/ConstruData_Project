# -*- coding: utf-8 -*-
"""
Script Dynamo/Civil 3D 2025/2026 — ConstruData BIM SABESP v5.0
Cria Pipe Network a partir do rede_dynamo.json.

REQUISITOS:
  - Civil 3D 2025.1+ (nodes PipeNetwork.ByName, Structure.ByPoint, Pipe.ByStructures)
  - Dynamo 3.2+ com CPython 3.7+ (NÃO IronPython)
  - Package: Civil3DToolkit (opcional, para acesso avançado)

COMO USAR:
  1. Dynamo → Novo Gráfico
  2. Inserir nó "Python Script" (CPython 3)
  3. Colar este código no nó Python
  4. Conectar entrada IN[0] = caminho do rede_dynamo.json
  5. Executar

ALTERNATIVA (nodes nativos, sem Python):
  File.ReadText → JSON.FromObject → List.GetItemAtIndex →
  PipeNetwork.ByName → Structure.ByPoint (loop) → Pipe.ByStructures (loop)
"""

import sys
import json
import clr

# ── Assemblies Civil 3D 2025+ ────────────────────────────────────────────────
clr.AddReference("AcMgd")
clr.AddReference("AcCoreMgd")
clr.AddReference("AcDbMgd")
clr.AddReference("AecBaseMgd")
clr.AddReference("AecPropDataMgd")
clr.AddReference("AeccDbMgd")

from Autodesk.AutoCAD.ApplicationServices import Application as AcadApp
from Autodesk.AutoCAD.DatabaseServices import (
    Transaction, OpenMode, ObjectId
)
from Autodesk.AutoCAD.Geometry import Point3d
from Autodesk.Civil.DatabaseServices import (
    PipeNetwork, Structure, Pipe
)
from Autodesk.Civil.ApplicationServices import CivilApplication

# ── Entrada do nó Dynamo ─────────────────────────────────────────────────────
# IN[0] = caminho do rede_dynamo.json
CAMINHO_JSON = IN[0] if IN and IN[0] else r"rede_dynamo.json"


def criar_pipe_network_v5(json_path: str) -> str:
    """
    Cria Pipe Network no Civil 3D 2025/2026 a partir do rede_dynamo.json.

    API NOVA (2025.1+):
      PipeNetwork.Create(db, name, desc, parts_list_id, layer_id)
      network.AddStructure(family, size, alignId, E, N, rim_elev, snap_to_align)
      struct.SumpElevation = cf
      network.AddPipe(family, size, alignId, struct_ini_id, struct_fim_id)
    """
    with open(json_path, encoding="utf-8") as f:
        dados = json.load(f)

    meta      = dados["metadata"]
    net_cfg   = dados["pipe_network"]
    pontos    = dados["pontos"]
    tubulacoes= dados["tubulacoes"]

    doc = AcadApp.DocumentManager.MdiActiveDocument
    if doc is None:
        raise RuntimeError("Nenhum documento Civil 3D aberto.")

    db     = doc.Database
    editor = doc.Editor
    pv_ids = {}
    log    = []

    with doc.LockDocument():
        with db.TransactionManager.StartTransaction() as tr:
            # ── Parts List ───────────────────────────────────────────────────
            civil_doc = CivilApplication.ActiveDocument
            parts_ids = list(civil_doc.Styles.PartsList)
            parts_id  = parts_ids[0] if parts_ids else db.BlockTableId

            # ── Criar rede ───────────────────────────────────────────────────
            net_id = PipeNetwork.Create(
                db,
                net_cfg.get("name", "REDE_SABESP"),
                net_cfg.get("description", "ConstruData BIM v5"),
                parts_id,
                db.LayerZero,
            )
            network = tr.GetObject(net_id, OpenMode.ForWrite)
            log.append(f"Rede criada: {net_cfg['name']}")

            # ── Estruturas (PVs) ─────────────────────────────────────────────
            for ponto in pontos:
                try:
                    x   = ponto.get("x") or 0
                    y   = ponto.get("y") or 0
                    ct  = ponto.get("ct") or ponto.get("z") or 0
                    cf  = ponto.get("cf") or ct

                    struct_id = network.AddStructure(
                        net_cfg.get("structure_family", "Sabesp_Tampa_PV"),
                        f"DN{ponto.get('dn_tampa_mm', 600)}",
                        ObjectId.Null,
                        x, y, ct,
                        False,
                    )
                    struct = tr.GetObject(struct_id, OpenMode.ForWrite)

                    # CF via SumpElevation (API 2025+)
                    try:
                        struct.SumpElevation = cf
                    except AttributeError:
                        try:
                            struct.SumpDepth = ct - cf
                        except Exception:
                            pass

                    pv_ids[ponto["id"]] = struct_id
                    log.append(f"  PV {ponto['id']}: CT={ct:.3f} CF={cf:.3f}")

                except Exception as ex:
                    log.append(f"  [ERRO] PV {ponto.get('id','?')}: {ex}")

            # ── Tubos ────────────────────────────────────────────────────────
            for tubo in tubulacoes:
                try:
                    id_ini = pv_ids.get(tubo.get("pv_ini",""))
                    id_fim = pv_ids.get(tubo.get("pv_fim",""))
                    if id_ini is None or id_fim is None:
                        log.append(f"  [AVISO] {tubo['id']}: PV não encontrado")
                        continue

                    pipe_id = network.AddPipe(
                        net_cfg.get("pipe_family", "Sabesp_Tubo_PVC"),
                        f"DN{tubo.get('dn_mm', 200)}",
                        ObjectId.Null,
                        id_ini,
                        id_fim,
                    )
                    log.append(f"  Tubo {tubo['id']}: DN{tubo.get('dn_mm')}mm")

                except Exception as ex:
                    log.append(f"  [ERRO] Tubo {tubo.get('id','?')}: {ex}")

            tr.Commit()

    resumo = (
        f"=== PIPE NETWORK CRIADA ===\n"
        f"Rede: {net_cfg['name']}\n"
        f"Projeto: {meta.get('projeto','')}\n"
        f"PVs: {len(pontos)} | Tubos: {len(tubulacoes)}\n"
        + "\n".join(log[:20])
    )
    editor.WriteMessage(f"\n{resumo}\n")
    return resumo


# ── Saída Dynamo ─────────────────────────────────────────────────────────────
try:
    OUT = criar_pipe_network_v5(CAMINHO_JSON)
except Exception as e:
    OUT = f"ERRO: {e}"
    raise
