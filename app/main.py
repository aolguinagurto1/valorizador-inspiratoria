import json
import os
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import uvicorn

from app.calculator import calculate_budget
from app.db import (
    create_budget,
    delete_budget,
    duplicate_budget,
    get_budget,
    get_budget_by_share_token,
    get_master_catalogs,
    init_db,
    list_budgets,
    update_budget,
    update_budget_status,
    update_master_catalogs,
)

app = FastAPI(title="Valorizador Inspiratoria", version="1.0.0")

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"


@app.middleware("http")
async def add_no_cache_headers(request: Request, call_next):
    response = await call_next(request)
    if request.url.path == "/" or request.url.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response


@app.on_event("startup")
def on_startup() -> None:
    init_db()


_INDICADORES_CACHE: Dict[str, Any] = {"ts": 0.0, "data": None}


@app.get("/api/indicadores")
def api_indicadores() -> Dict[str, Any]:
    now_ts = time.time()
    if _INDICADORES_CACHE["data"] and (now_ts - _INDICADORES_CACHE["ts"]) < 3600:
        return _INDICADORES_CACHE["data"]
    try:
        req = urllib.request.Request("https://mindicador.cl/api", headers={"User-Agent": "ValorizadorInspiratoria/1.0"})
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        data = {
            "uf": float(raw["uf"]["valor"]),
            "usd": float(raw["dolar"]["valor"]),
            "cop": 4.3052,
            "date": raw["uf"].get("fecha", datetime.now(timezone.utc).isoformat())[:10],
            "source": "mindicador.cl",
        }
        _INDICADORES_CACHE["ts"] = now_ts
        _INDICADORES_CACHE["data"] = data
        return data
    except Exception:
        return {
            "uf": 38500.0,
            "usd": 980.0,
            "cop": 4.3052,
            "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "source": "fallback",
        }


@app.post("/api/budgets/{budget_id}/status")
def api_update_budget_status(budget_id: int, payload: Dict[str, Any]):
    status = str(payload.get("status", "Borrador"))
    reviewed_by = str(payload.get("reviewed_by", "")).strip()
    updated = update_budget_status(budget_id, status, reviewed_by)
    if not updated:
        raise HTTPException(status_code=404, detail="Presupuesto no encontrado")
    updated["calculation"] = calculate_budget(updated["data"])
    return updated


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "app": "Valorizador Inspiratoria"}


@app.get("/api/auth/status")
def auth_status() -> Dict[str, bool]:
    return {"required": bool(os.environ.get("APP_ACCESS_CODE", "").strip())}


@app.post("/api/auth/verify")
def auth_verify(payload: Dict[str, Any]) -> Dict[str, bool]:
    expected = os.environ.get("APP_ACCESS_CODE", "").strip()
    if not expected:
        return {"ok": True}
    if str(payload.get("code", "")).strip() == expected:
        return {"ok": True}
    raise HTTPException(status_code=401, detail="Código de acceso incorrecto")


@app.get("/api/public/quotes/{share_token}")
def api_public_quote(share_token: str):
    b = get_budget_by_share_token(share_token)
    if not b:
        raise HTTPException(status_code=404, detail="Propuesta no encontrada")
    d = b["data"]
    calc = calculate_budget(d)
    return {
        "name": d.get("name", ""),
        "client": d.get("client", ""),
        "participants": d.get("participants", 1),
        "months": d.get("months", 1),
        "payment_milestones": d.get("payment_milestones", 1),
        "billing_milestones": d.get("billing_milestones", "40% / 30% / 30%"),
        "validity_days": d.get("validity_days", 30),
        "contract_currency": d.get("contract_currency", "UF"),
        "tax_regime": calc["tax_regime"],
        "total_hours": calc["total_hours"],
        "rates": d.get("rates", {}),
        "precio_venta": calc["precio_venta"],
        "iva": calc["iva"],
        "precio_venta_con_iva": calc["precio_venta_con_iva"],
        "costo_participante": calc["costo_participante"],
        "sence_coverage_clp": calc["sence_coverage_clp"],
        "chapters": {
            "facilitadores": len(d.get("facilitators", [])),
            "audiovisual": len(d.get("audiovisual", [])),
            "materiales": len(d.get("materials", [])),
            "informes": len(d.get("reports", [])),
            "logistica": len(d.get("travel", [])) + len(d.get("catering", [])),
        },
    }


@app.get("/api/catalogs")
def api_get_catalogs() -> Dict[str, Any]:
    return get_master_catalogs()


@app.put("/api/catalogs")
def api_update_catalogs(payload: Dict[str, Any]) -> Dict[str, Any]:
    return update_master_catalogs(payload)


@app.post("/api/calculate")
def api_calculate(payload: Dict[str, Any]) -> Dict[str, Any]:
    return calculate_budget(payload)


@app.get("/api/budgets")
def api_list_budgets():
    return list_budgets()


@app.post("/api/budgets")
def api_create_budget(payload: Dict[str, Any]):
    created = create_budget(payload)
    created["calculation"] = calculate_budget(created["data"])
    return created


@app.get("/api/budgets/{budget_id}")
def api_get_budget(budget_id: int):
    b = get_budget(budget_id)
    if not b:
        raise HTTPException(status_code=404, detail="Presupuesto no encontrado")
    b["calculation"] = calculate_budget(b["data"])
    return b


@app.put("/api/budgets/{budget_id}")
def api_update_budget(budget_id: int, payload: Dict[str, Any]):
    updated = update_budget(budget_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Presupuesto no encontrado")
    updated["calculation"] = calculate_budget(updated["data"])
    return updated


@app.post("/api/budgets/{budget_id}/duplicate")
def api_duplicate_budget(budget_id: int):
    dup = duplicate_budget(budget_id)
    if not dup:
        raise HTTPException(status_code=404, detail="Presupuesto no encontrado")
    dup["calculation"] = calculate_budget(dup["data"])
    return dup


@app.delete("/api/budgets/{budget_id}")
def api_delete_budget(budget_id: int):
    ok = delete_budget(budget_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Presupuesto no encontrado")
    return {"deleted": True}


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def serve_index():
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        return {"message": "Valorizador Inspiratoria API"}
    return FileResponse(str(index_file))


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 3000))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=False)
