import os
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
    get_master_catalogs,
    init_db,
    list_budgets,
    update_budget,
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


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "app": "Valorizador Inspiratoria"}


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
