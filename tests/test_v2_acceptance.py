from app.calculator import calculate_budget
from app.catalogs import get_default_bch_budget


def test_bch_exact_baseline_preserved():
    bch = get_default_bch_budget()
    res = calculate_budget(bch)

    assert bch["rates"]["uf"] == 44051.25
    assert bch["markup"] == 0.61

    # Precio Venta: 726.2024 UF / $31.990.123,57 (~$31.990.124)
    assert abs(res["precio_venta"]["uf"] - 726.2024) < 1e-4
    assert round(res["precio_venta"]["clp"]) == 31990124

    # Costos base: Variables + Fijos + Reserva = 365.7415 UF
    costos_base_uf = res["variables"]["uf"] + res["fijos"]["uf"] + res["reserva"]["uf"]
    assert abs(costos_base_uf - 365.7415) < 1e-3

    # Margen bruto real: 223.1023 UF / 30.72%
    assert abs(res["margen_utilidad"]["uf"] - 223.1023) < 1e-4
    assert abs(res["margen_utilidad"]["pct_precio_venta"] - 30.72) < 0.02


def test_security_docs_disabled_and_401_without_session(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import app

    monkeypatch.setenv("APP_ACCESS_CODE", "secreto-2027")
    with TestClient(app) as client:
        assert client.get("/docs").status_code == 404
        assert client.get("/redoc").status_code == 404
        for route in ("/openapi.json", "/api/budgets", "/api/budgets/1", "/api/catalogs"):
            assert client.get(route).status_code == 401
        assert client.post("/api/calculate", json={}).status_code == 401
        # With valid header, succeeds
        assert client.get("/api/budgets", headers={"X-Access-Code": "secreto-2027"}).status_code == 200
        assert client.get("/openapi.json", headers={"X-Access-Code": "secreto-2027"}).status_code == 200
