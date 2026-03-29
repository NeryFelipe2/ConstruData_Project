"""Integracao de texto com o Vercel AI Gateway."""
from __future__ import annotations

import json
import os
from typing import Any

AI_GATEWAY_BASE_URL = "https://ai-gateway.vercel.sh/v1"
DEFAULT_ASSISTANT_MODEL = os.environ.get(
    "AI_GATEWAY_MODEL_ASSISTANT",
    "google/gemini-3-flash",
)
DEFAULT_SUMMARY_MODEL = os.environ.get(
    "AI_GATEWAY_MODEL_SUMMARY",
    DEFAULT_ASSISTANT_MODEL,
)

SYSTEM_ENGENHEIRO = (
    "Voce e um engenheiro sanitarista senior especialista em agua, esgoto, "
    "obras de saneamento e normas SABESP. Responda em portugues do Brasil, "
    "de forma tecnica, objetiva e orientada para execucao em campo."
)


def _get_api_key() -> str | None:
    return os.environ.get("AI_GATEWAY_API_KEY") or os.environ.get("VERCEL_OIDC_TOKEN")


def gateway_disponivel() -> bool:
    return bool(_get_api_key())


def _serializar_contexto(contexto: Any) -> str:
    if contexto is None:
        return ""
    if isinstance(contexto, str):
        return contexto.strip()
    try:
        return json.dumps(contexto, indent=2, ensure_ascii=False)
    except TypeError:
        return str(contexto)


def _get_client():
    api_key = _get_api_key()
    if not api_key:
        raise RuntimeError(
            "AI Gateway nao configurado. Defina AI_GATEWAY_API_KEY no backend."
        )

    try:
        from openai import OpenAI
    except ImportError as exc:
        raise RuntimeError(
            "Dependencia 'openai' nao instalada. Rode pip install -r backend/requirements.txt."
        ) from exc

    return OpenAI(api_key=api_key, base_url=AI_GATEWAY_BASE_URL)


def gerar_texto(
    prompt: str,
    *,
    system: str | None = None,
    model: str | None = None,
    temperature: float = 0.2,
    max_tokens: int = 2048,
) -> str:
    if not prompt or not prompt.strip():
        raise ValueError("Prompt vazio para AI Gateway")

    client = _get_client()
    messages: list[dict[str, str]] = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt.strip()})

    response = client.chat.completions.create(
        model=model or DEFAULT_ASSISTANT_MODEL,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
    )

    content = response.choices[0].message.content
    if content is None:
        return ""
    if isinstance(content, str):
        return content.strip()
    return str(content).strip()


def perguntar(pergunta: str, contexto: Any = "", model: str | None = None) -> str:
    pergunta = (pergunta or "").strip()
    if not pergunta:
        raise ValueError("Campo 'pergunta' obrigatorio")

    contexto_texto = _serializar_contexto(contexto)
    prompt = (
        "CONTEXTO DO PROJETO:\n"
        f"{contexto_texto or 'Sem contexto adicional.'}\n\n"
        "PERGUNTA:\n"
        f"{pergunta}\n\n"
        "Se houver dados insuficientes, diga isso explicitamente antes da recomendacao."
    )
    return gerar_texto(
        prompt,
        system=SYSTEM_ENGENHEIRO,
        model=model or DEFAULT_ASSISTANT_MODEL,
    )


def gerar_resumo_executivo(dados: Any = None, *, model: str | None = None) -> str:
    contexto_texto = _serializar_contexto(dados)
    prompt = (
        "DADOS DO PROJETO:\n"
        f"{contexto_texto or 'Sem dados estruturados.'}\n\n"
        "Gere um resumo executivo em portugues do Brasil com no maximo 200 palavras.\n"
        "Cubra: situacao atual, producao, riscos, pendencias e proximos passos.\n"
        "Seja direto, com foco gerencial e operacional."
    )
    return gerar_texto(
        prompt,
        system=SYSTEM_ENGENHEIRO,
        model=model or DEFAULT_SUMMARY_MODEL,
    )
