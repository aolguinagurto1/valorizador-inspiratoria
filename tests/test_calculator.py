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

    # Margen Utilidad = Precio Venta - Variables - Fijos - Reserva - Comisiones = 223.1023 UF (30.72% de Precio Venta)
    assert abs(res["margen_utilidad"]["uf"] - 223.1023) < 1e-4
    assert abs(res["margen_utilidad"]["pct_precio_venta"] - 30.72) < 0.02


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
        assert len(cats["facilitators"]) == 41
        assert len(cats["audiovisual"]) == 53


def test_chilean_2027_math_and_public_share_security():
    base = get_default_bch_budget()

    # 1. CLP inflation adjustment
    b_inf = dict(base, clp_inflation_pct=10.0)
    res_inf = calculate_budget(b_inf)
    assert res_inf["variables"]["uf"] > 255.9177

    # 2. Gross margin mode
    b_gm = dict(base, margin_mode="gross_margin", markup=0.35)
    res_gm = calculate_budget(b_gm)
    assert res_gm["precio_neto"]["uf"] > 0

    # 3. Execution year 2027 -> 16% BH retention & Afecto IVA 19%
    b_iva = dict(base, execution_year=2027, tax_regime="afecto_iva")
    res_iva = calculate_budget(b_iva)
    assert res_iva["bh_retention_rate"] == 0.16
    assert abs(res_iva["precio_venta_con_iva"]["uf"] - res_iva["precio_venta"]["uf"] * 1.19) < 1e-3

    # 4. Public share endpoint never exposes internal costs or margins
    with TestClient(app) as client:
        budgets = client.get("/api/budgets").json()
        token = budgets[0]["share_token"]
        pub = client.get(f"/api/public/quotes/{token}")
        assert pub.status_code == 200
        data = pub.json()
        assert "precio_venta" in data
        assert "margen_utilidad" not in data
        assert "variables" not in data
        assert "fijos" not in data
        assert "commissions" not in data


def test_idempotent_seed_and_extended_catalogs():
    from app.db import init_db, list_budgets, get_master_catalogs

    init_db()
    init_db()
    budgets = list_budgets()
    names = [b["name"] for b in budgets]
    assert names.count("BCH | Maestros gui 2027 v1") == 1
    assert names.count("Inspiratoria | Academia Liderazgo Ejecutivo 2027 (Plantilla)") == 1

    cats = get_master_catalogs()
    fac_codes = [x["code"] for x in cats["facilitators"]]
    assert "FAC34" in fac_codes
    assert "FAC41" in fac_codes
    assert len(fac_codes) == len(set(fac_codes))


def test_legacy_budgets_table_migration(tmp_path, monkeypatch):
    import sqlite3
    import app.db as db_mod

    legacy_db = str(tmp_path / "legacy.db")
    monkeypatch.setenv("SQLITE_PATH", legacy_db)
    monkeypatch.setattr(db_mod, "IS_POSTGRES", False)

    # Create legacy budgets table WITHOUT share_token, status, reviewed_by, reviewed_at
    conn = sqlite3.connect(legacy_db)
    conn.execute(
        """
        CREATE TABLE budgets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            client TEXT NOT NULL DEFAULT '',
            data_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()

    db_mod.init_db()
    rows = db_mod.list_budgets()
    assert len(rows) >= 1
    assert rows[0]["status"] == "Borrador"
    created = db_mod.create_budget(get_default_bch_budget())
    assert created["status"] == "Borrador"
    updated = db_mod.update_budget(created["id"], {**created["data"], "status": "Aprobada", "reviewed_by": "QA"})
    assert updated["status"] == "Aprobada"
