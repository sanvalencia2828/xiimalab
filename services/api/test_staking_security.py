"""
Tests de seguridad de routes/staking.py.

Correr desde services/api:  python -m pytest test_staking_security.py -q
No tocan la base de datos ni Stellar: el motor de staking se sustituye por un stub.
"""
import hashlib
import hmac
import importlib.util
import json
import pathlib
import sys
import types

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

SECRET = "test-hottok"
INTERNAL = "test-internal-token"
PUBKEY = "G" + "A" * 55


def _load_app(monkeypatch, secret=SECRET, internal=INTERNAL):
    calls = {"escrow": 0, "aura": 0, "apply": 0}

    async def create_staking_escrow(**kwargs):
        calls["escrow"] += 1
        return {"escrow_id": "e1"}

    async def record_aura_image(**kwargs):
        calls["aura"] += 1
        return {}

    async def record_hackathon_application(**kwargs):
        calls["apply"] += 1
        return {}

    async def get_user_escrow_status(user_id):
        return {}

    stub = types.ModuleType("staking_manager")
    stub.create_staking_escrow = create_staking_escrow
    stub.record_aura_image = record_aura_image
    stub.record_hackathon_application = record_hackathon_application
    stub.get_user_escrow_status = get_user_escrow_status
    monkeypatch.setitem(sys.modules, "staking_manager", stub)
    if "db" not in sys.modules:
        db_stub = types.ModuleType("db")
        db_stub.get_db = lambda: None
        monkeypatch.setitem(sys.modules, "db", db_stub)

    monkeypatch.setenv("HOTMART_WEBHOOK_SECRET", secret)
    monkeypatch.setenv("INTERNAL_API_TOKEN", internal)
    monkeypatch.setenv("STAKING_MAX_XLM", "100")
    monkeypatch.delenv("HOTMART_ALLOWED_PRODUCT_IDS", raising=False)
    # Carga routes/staking.py directamente, sin ejecutar routes/__init__.py (importa todos los routers).
    path = pathlib.Path(__file__).parent / "routes" / "staking.py"
    spec = importlib.util.spec_from_file_location("staking_under_test", path)
    staking = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(staking)

    app = FastAPI()
    app.include_router(staking.router, prefix="/staking")
    return TestClient(app), calls


def _payload(**over):
    p = {
        "order_id": "o1", "product_id": "p1", "buyer_email": "a@b.c",
        "buyer_name": "A", "stellar_pubkey": PUBKEY, "amount_xlm": 10,
    }
    p.update(over)
    return json.dumps(p).encode()


def test_webhook_sin_cabecera_se_rechaza(monkeypatch):
    client, calls = _load_app(monkeypatch)
    r = client.post("/staking/hotmart-webhook", content=_payload())
    assert r.status_code == 401
    assert calls["escrow"] == 0


def test_webhook_sin_secreto_configurado_se_rechaza(monkeypatch):
    client, calls = _load_app(monkeypatch, secret="")
    r = client.post("/staking/hotmart-webhook", content=_payload(),
                    headers={"X-HOTMART-HOTTOK": "cualquiera"})
    assert r.status_code == 503
    assert calls["escrow"] == 0


def test_webhook_con_hottok_valido_crea_escrow(monkeypatch):
    client, calls = _load_app(monkeypatch)
    r = client.post("/staking/hotmart-webhook", content=_payload(),
                    headers={"X-HOTMART-HOTTOK": SECRET})
    assert r.status_code == 201
    assert calls["escrow"] == 1


def test_webhook_con_hmac_del_cuerpo_crudo_es_valido(monkeypatch):
    client, calls = _load_app(monkeypatch)
    body = _payload()
    sig = hmac.new(SECRET.encode(), body, hashlib.sha256).hexdigest()
    r = client.post("/staking/hotmart-webhook", content=body,
                    headers={"X-Hotmart-Signature": sig})
    assert r.status_code == 201


def test_webhook_rechaza_monto_sobre_el_tope(monkeypatch):
    client, calls = _load_app(monkeypatch)
    r = client.post("/staking/hotmart-webhook", content=_payload(amount_xlm=5000),
                    headers={"X-HOTMART-HOTTOK": SECRET})
    assert r.status_code == 400
    assert calls["escrow"] == 0


def test_webhook_rechaza_pubkey_invalida(monkeypatch):
    client, calls = _load_app(monkeypatch)
    r = client.post("/staking/hotmart-webhook", content=_payload(stellar_pubkey="S" + "A" * 55),
                    headers={"X-HOTMART-HOTTOK": SECRET})
    assert r.status_code == 400


@pytest.mark.parametrize("path,body", [
    ("/staking/aura-milestone", {"user_id": "u"}),
    ("/staking/hackathon-apply", {"user_id": "u", "hackathon_id": "h", "hackathon_title": "t"}),
])
def test_hitos_exigen_token_interno(monkeypatch, path, body):
    client, calls = _load_app(monkeypatch)
    assert client.post(path, json=body).status_code == 401
    assert client.post(path, json=body, headers={"X-Internal-Token": "malo"}).status_code == 401
    assert client.post(path, json=body, headers={"X-Internal-Token": INTERNAL}).status_code == 200
    assert calls["aura"] + calls["apply"] == 1
