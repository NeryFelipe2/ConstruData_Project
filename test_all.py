#!/usr/bin/env python3
"""
Smoke tests para o launcher V17.
Assume que o backend ja esta rodando em http://127.0.0.1:5001.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request

BASE_URL = "http://127.0.0.1:5001/api"


def request_json(path: str, method: str = "GET", payload: dict | None = None):
    body = None
    headers = {}
    if payload is not None:
        body = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=body,
        headers=headers,
        method=method,
    )
    with urllib.request.urlopen(req, timeout=20) as response:
        raw = response.read().decode("utf-8")
        return response.status, json.loads(raw) if raw else {}


def run_test(
    name: str, path: str, method: str = "GET", payload: dict | None = None
) -> bool:
    try:
        status, data = request_json(path, method=method, payload=payload)
        print(f"[OK] {name}: HTTP {status}")
        if isinstance(data, dict) and data:
            print(f"     keys: {', '.join(list(data.keys())[:6])}")
        return True
    except urllib.error.HTTPError as exc:
        print(f"[FAIL] {name}: HTTP {exc.code}")
        try:
            body = exc.read().decode("utf-8", errors="replace")
            print(f"       body: {body[:400]}")
        except Exception:
            pass
        return False
    except Exception as exc:
        print(f"[FAIL] {name}: {exc}")
        return False


def main() -> int:
    tests = [
        ("hello", "/hello"),
        ("logs", "/logs"),
        ("sinapi", "/sinapi"),
        (
            "bdi",
            "/bdi",
            "POST",
            {"ac": 8.0, "sg": 0.7, "ri": 2.0, "df": 1.5, "l": 10.0, "t": 3.5},
        ),
        (
            "hidraulica",
            "/hidraulica",
            "POST",
            {"dn": 150, "declividade": 0.01, "n": 0.013, "q": 12.5},
        ),
        (
            "quantitativos",
            "/quantitativos",
            "POST",
            {
                "trechos": [
                    {
                        "montante": "PV01",
                        "jusante": "PV02",
                        "extensao": 120.0,
                        "dn": 150,
                        "declividade": 0.01,
                        "profundidade": 1.8,
                        "material": "PVC",
                    }
                ],
                "cfg": {},
            },
        ),
    ]

    failures = 0
    for item in tests:
        if not run_test(*item):
            failures += 1

    if failures:
        print(f"\nResultado: {failures} teste(s) falharam.")
        return 1

    print("\nResultado: todos os smoke tests passaram.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
