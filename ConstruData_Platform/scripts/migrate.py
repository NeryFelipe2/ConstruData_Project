"""
ConstruData Platform — Migração Supabase
Executa o arquivo sql/05_extensions.sql via Management API do Supabase.

Uso:
  1. Obtenha seu Access Token em: supabase.com → Account → Access Tokens
  2. Execute: python scripts/migrate.py --token SEU_ACCESS_TOKEN
  OU defina a variável: SUPABASE_ACCESS_TOKEN=... python scripts/migrate.py
"""
import os
import sys
import argparse
import urllib.request
import json

SUPABASE_URL = "https://vblfdikfobsirwpdnybw.supabase.co"
PROJECT_REF  = SUPABASE_URL.split("//")[1].split(".")[0]  # vblfdikfobsirwpdnybw

SQL_FILE = os.path.join(os.path.dirname(__file__), "..", "sql", "05_extensions.sql")


def run_migration(access_token: str):
    with open(SQL_FILE, "r", encoding="utf-8") as f:
        sql = f.read()

    # Remove comentários de verificação (linhas que começam com --)
    lines = [l for l in sql.splitlines() if not l.strip().startswith("--") or l.strip() == "--"]
    sql_clean = "\n".join(lines)

    url = f"https://api.supabase.com/v1/projects/{PROJECT_REF}/database/query"
    payload = json.dumps({"query": sql_clean}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {access_token}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = resp.read().decode("utf-8")
            print("✅ Migração concluída com sucesso!")
            print(body[:500])
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8")
        print(f"❌ Erro HTTP {e.code}: {body[:500]}")
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description="Migração Supabase ConstruData v2.0")
    parser.add_argument("--token", default=os.getenv("SUPABASE_ACCESS_TOKEN"), help="Supabase personal access token")
    args = parser.parse_args()

    if not args.token:
        print("❌ Access token não fornecido.")
        print("   Obtenha em: https://supabase.com/dashboard/account/tokens")
        print("   Uso: python scripts/migrate.py --token SEU_TOKEN")
        sys.exit(1)

    print(f"🔄 Conectando ao projeto: {PROJECT_REF}")
    print(f"📄 Executando: {SQL_FILE}")
    run_migration(args.token)


if __name__ == "__main__":
    main()
