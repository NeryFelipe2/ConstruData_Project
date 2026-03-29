"""Rotas REST para operacoes de IA: Gemini, LLM assistant, resumos."""
from __future__ import annotations

import base64
import json
from typing import Any

from fastapi import APIRouter, HTTPException, UploadFile, File, Form

router = APIRouter(tags=["ai"])
_MULTIPART_DETAIL = "Upload desabilitado: dependencia python-multipart ausente no backend"

try:
    import multipart  # type: ignore  # noqa: F401

    _MULTIPART_AVAILABLE = True
except Exception:
    _MULTIPART_AVAILABLE = False


# ---------------------------------------------------------------------------
# POST /api/ai/analyze-photo
# ---------------------------------------------------------------------------
if _MULTIPART_AVAILABLE:
    @router.post("/api/ai/analyze-photo")
    async def api_analyze_photo(
        file: UploadFile = File(...),
        prompt: str = Form(default="Analise esta foto de obra de saneamento. Identifique: tipo de servico, condicao da vala, tubulacao visivel, EPIs, e eventuais nao-conformidades."),
    ):
        """Analisa foto de campo via Gemini Vision."""
        try:
            from motors.motor_gemini import analisar_imagem
        except ImportError:
            raise HTTPException(
                status_code=501,
                detail="Motor Gemini nao disponivel (instale google-generativeai e configure GEMINI_API_KEY)",
            )

        if not file.filename:
            raise HTTPException(status_code=400, detail="Nenhum arquivo enviado")

        allowed_types = {"image/jpeg", "image/png", "image/webp", "image/heic"}
        if file.content_type and file.content_type not in allowed_types:
            raise HTTPException(
                status_code=400,
                detail=f"Tipo '{file.content_type}' nao suportado. Aceitos: {sorted(allowed_types)}",
            )

        try:
            image_bytes = await file.read()
            image_b64 = base64.b64encode(image_bytes).decode("utf-8")

            resultado = analisar_imagem(
                image_data=image_b64,
                prompt=prompt,
                mime_type=file.content_type or "image/jpeg",
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Erro na analise Gemini: {exc}")

        return {
            "ok": True,
            "filename": file.filename,
            "analise": resultado if isinstance(resultado, dict) else {"texto": str(resultado)},
        }
else:
    @router.post("/api/ai/analyze-photo")
    def api_analyze_photo_indisponivel():
        raise HTTPException(status_code=503, detail=_MULTIPART_DETAIL)


# ---------------------------------------------------------------------------
# POST /api/ai/assistant
# ---------------------------------------------------------------------------
@router.post("/api/ai/assistant")
def api_assistant(payload: dict):
    """Assistente IA para perguntas sobre o projeto, normas SABESP, ProSaneamento."""
    pergunta = payload.get("pergunta", "").strip()
    contexto = payload.get("contexto", "")

    if not pergunta:
        raise HTTPException(status_code=400, detail="Campo 'pergunta' obrigatorio")

    respostas_faq: dict[str, str] = {
        "declividade": "Declividade minima para esgoto DN150: 0.005 m/m (NTS181 SABESP). Para DN200: 0.003 m/m.",
        "profundidade": "Profundidade minima de rede coletora: 0.90m em passeio, 1.00m em via publica (NTS025).",
        "manning": "Coeficiente de Manning para esgoto PVC: n=0.013 (NTS025 SABESP).",
        "vala": "Largura minima de vala: DN + 0.30m em cada lado. Para DN150: 0.60m. Lastro de brita: 0.15m.",
        "bdi": "BDI padrao contrato SLNR: 1.25 (25%). Conforme LST_VALA.DEF ProSaneamento.",
    }

    gateway_error: str | None = None
    try:
        from motors.motor_ai_gateway import gateway_disponivel, perguntar as perguntar_gateway
    except ImportError:
        gateway_disponivel = lambda: False
        perguntar_gateway = None

    if perguntar_gateway is not None and gateway_disponivel():
        try:
            resposta = perguntar_gateway(pergunta=pergunta, contexto=contexto)
            return {
                "resposta": resposta if isinstance(resposta, str) else str(resposta),
                "motor_disponivel": True,
                "fonte": "Vercel AI Gateway",
            }
        except Exception as exc:
            gateway_error = str(exc)

    try:
        from motors.motor_llm import consultar as perguntar_legado
    except ImportError:
        perguntar_legado = None

    if perguntar_legado is not None:
        try:
            resposta = perguntar_legado(pergunta=pergunta, contexto_dados=contexto)
            return {
                "resposta": resposta if isinstance(resposta, str) else str(resposta),
                "motor_disponivel": True,
                "fonte": "LLM legado" if gateway_error is None else "LLM legado (fallback apos gateway)",
            }
        except Exception as exc:
            if gateway_error is None:
                gateway_error = str(exc)

    resposta = None
    pergunta_lower = pergunta.lower()
    for chave, resp in respostas_faq.items():
        if chave in pergunta_lower:
            resposta = resp
            break

    if resposta is None:
        resposta = (
            "Motor LLM nao disponivel. Configure AI_GATEWAY_API_KEY no backend "
            "ou uma chave direta de LLM. Para duvidas sobre normas SABESP, consulte NTS025, NTS181, NTS292."
        )

    return {
        "resposta": resposta,
        "motor_disponivel": False,
        "fonte": "FAQ interno" if gateway_error is None else "FAQ interno (fallback)",
    }


# ---------------------------------------------------------------------------
# POST /api/ai/summary
# ---------------------------------------------------------------------------
@router.post("/api/ai/summary")
def api_summary(payload: dict = {}):
    """Gera resumo executivo do projeto (status, producao, pendencias)."""
    nucleo = payload.get("nucleo", "")

    # Coletar dados do banco para o resumo
    from core.database import get_session
    from core.models import NS
    from sqlalchemy import func

    with get_session() as session:
        query = session.query(NS)
        if nucleo:
            query = query.filter(NS.nucleo == nucleo)

        total = query.count()
        status_counts = (
            session.query(NS.status, func.count(NS.id))
            .group_by(NS.status)
        )
        if nucleo:
            status_counts = status_counts.filter(NS.nucleo == nucleo)
        status_counts = {s or "sem_status": c for s, c in status_counts.all()}

    dados_resumo = {
        "nucleo": nucleo or "TODOS",
        "total_ns": total,
        "por_status": status_counts,
    }

    # Tentar resumo via AI Gateway
    try:
        from motors.motor_ai_gateway import gateway_disponivel, gerar_resumo_executivo
    except ImportError:
        gateway_disponivel = lambda: False
        gerar_resumo_executivo = None

    if gerar_resumo_executivo is not None and gateway_disponivel():
        try:
            texto = gerar_resumo_executivo(dados=dados_resumo)
            return {
                "ok": True,
                "resumo_texto": texto,
                "dados": dados_resumo,
                "motor_disponivel": True,
                "fonte": "Vercel AI Gateway",
            }
        except Exception:
            pass

    # Fallback via motor legado
    try:
        from motors.motor_llm import resumo_executivo
    except ImportError:
        resumo_executivo = None

    if resumo_executivo is not None:
        try:
            texto = resumo_executivo(json.dumps(dados_resumo, ensure_ascii=False, indent=2))
            return {
                "ok": True,
                "resumo_texto": texto,
                "dados": dados_resumo,
                "motor_disponivel": True,
                "fonte": "LLM legado",
            }
        except Exception:
            pass

    # Fallback: resumo formatado sem IA
    linhas = [
        f"RESUMO EXECUTIVO - Nucleo: {dados_resumo['nucleo']}",
        f"Total de NS: {total}",
        "Status:",
    ]
    for status, count in status_counts.items():
        pct = round(100 * count / total, 1) if total > 0 else 0
        linhas.append(f"  - {status}: {count} ({pct}%)")

    return {
        "ok": True,
        "resumo_texto": "\n".join(linhas),
        "dados": dados_resumo,
        "motor_disponivel": False,
    }
# ---------------------------------------------------------------------------
# POST /api/ai/analytics
# ---------------------------------------------------------------------------
@router.post("/api/ai/analytics")
def api_ai_analytics(payload: dict = {}):
    """Executa motor de Analytics Meta (XGBoost) migrado da V5."""
    nucleo = payload.get("nucleo", "OBRA_ATIVA")
    
    try:
        from motors.construdata_analytics import processar_analytics
        from core.config import PROJECT_ROOT
        
        # Simula caminho de arquivo de execucao (verdade central da V5)
        out_root = PROJECT_ROOT / "backend" / "SAIDA_HYDRONETWORK"
        exec_json = str(out_root / nucleo.upper() / "PLANEJAMENTO" / "EXECUCAO_DIARIA.json")
        out_dir = str(out_root / nucleo.upper() / "ANALYTICS")
        
        # Se nao existe arquivo real, o motor lida ou retornamos status
        resultado = processar_analytics(exec_json, out_dir)
        return {"ok": True, "resultado": resultado}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro no Analytics: {exc}")
