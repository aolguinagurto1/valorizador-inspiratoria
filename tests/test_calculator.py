import os
import tempfile
import pytest
from fastapi.testclient import TestClient

from app.calculator import calculate_budget
from app.catalogs import get_default_bch_budget
from app.main import app


def test_bch_maestros_gui_2027_v1_exact_formulas():
    budget = get_default_bch_budget()
    res = calculate_budget(budget)

    # Facilitadores = 204.75 UF
    assert abs(res["breakdown"]["facilitadores"]["uf"] - 204.75) < 1e-4

    # Variables = 204.75 UF + $1.666.000 + $350.000 + $238.000 = $11.273.493,44 CLP = 255.9177 UF
    assert abs(res["variables"]["uf"] - 255.9177) < 1e-4
    assert abs(res["variables"]["clp"] - 11273493.44) < 0.05

    # Reserva = 10% * Variables = 25.5918 UF
    assert abs(res["reserva"]["uf"] - 25.5918) < 1e-4

    # Fijos (6m, Clase C) = $297.600 + $3.412.928,73 = $3.710.528,73 CLP (84.2321 UF)
    assert res["project_class"] == "C"
    assert abs(res["fijos"]["clp"] - 3710528.73) < 0.05
    assert abs(res["fijos"]["uf"] - 84.2321) < 1e-4

    # Precio Neto = (Variables + Fijos + Reserva) * (1 + Markup) = 588.8439 UF ($25.939.308,12 CLP)
    assert abs(res["precio_neto"]["uf"] - 588.8439) < 1e-4
    assert abs(res["precio_neto"]["clp"] - 25939308.12) < 0.05

    # Costos Venta = suma(% comisiones) * Precio Neto = 137.3585 UF ($6.050.815,45 CLP)
    assert abs(res["costos_venta"]["uf"] - 137.3585) < 1e-4
    assert abs(res["costos_venta"]["clp"] - 6050815.45) < 0.05

    # Precio Venta = Precio Neto + Costos Venta = 726.2024 UF ($31.990.123,57 CLP)
    assert abs(res["precio_venta"]["uf"] - 726.2024) < 1e-4
    assert abs(res["precio_venta"]["clp"] - 31990123.57) < 0.05

    # Costo/Participante = Precio Venta / 15 = 48.4135 UF
    assert abs(res["costo_participante"]["uf"] - 48.4135) < 1e-4

    # Margen Utilidad = Precio Neto - Variables - Fijos = 248.6941 UF (34.25% de Precio Venta)
    assert abs(res["margen_utilidad"]["uf"] - 248.6941) < 1e-4
    assert abs(res["margen_utilidad"]["pct_precio_venta"] - 34.25) < 0.02


def test_api_crud_and_calculate():
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        # List seeded budgets
        r = client.get("/api/budgets")
        assert r.status_code == 200
        budgets = r.json()
        assert len(budgets) >= 1
        first_id = budgets[0]["id"]

        # Get budget
        r = client.get(f"/api/budgets/{first_id}")
        assert r.status_code == 200
        assert abs(r.json()["calculation"]["precio_venta"]["uf"] - 726.2024) < 1e-4

        # Duplicate budget
        r = client.post(f"/api/budgets/{first_id}/duplicate")
        assert r.status_code == 200
        dup_id = r.json()["id"]
        assert "(Copia)" in r.json()["name"]

        # Delete duplicate
        r = client.delete(f"/api/budgets/{dup_id}")
        assert r.status_code == 200
        assert r.json()["deleted"] is True

        # Catalogs
        r = client.get("/api/catalogs")
        assert r.status_code == 200
        cats = r.json()
        assert len(cats["facilitators"]) == 33
        assert len(cats["audiovisual"]) == 52
