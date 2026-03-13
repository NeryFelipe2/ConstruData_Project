"""
Vercel Serverless Entry Point — aponta para o app FastAPI em main.py
"""
from main import app  # noqa: F401  — Vercel importa `app` deste módulo
