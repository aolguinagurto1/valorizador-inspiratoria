import json
import os
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.catalogs import DEFAULT_MASTER_CATALOGS, get_default_bch_budget


def _resolve_db_path() -> str:
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if db_url.startswith("sqlite:///"):
        return db_url.replace("sqlite:///", "", 1)
    if db_url.startswith("sqlite://"):
        return db_url.replace("sqlite://", "", 1)
    return os.environ.get("SQLITE_PATH", "valorizador.db")


DB_PATH = _resolve_db_path()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS budgets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                client TEXT NOT NULL DEFAULT '',
                data_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS catalogs (
                key TEXT PRIMARY KEY,
                data_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.commit()

        # Seed default BCH budget if empty
        count = conn.execute("SELECT COUNT(*) FROM budgets").fetchone()[0]
        if count == 0:
            now = datetime.now(timezone.utc).isoformat()
            bch = get_default_bch_budget()
            conn.execute(
                "INSERT INTO budgets (name, client, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (bch["name"], bch["client"], json.dumps(bch, ensure_ascii=False), now, now),
            )
            conn.commit()

        # Seed master catalogs if empty
        cat_count = conn.execute("SELECT COUNT(*) FROM catalogs").fetchone()[0]
        if cat_count == 0:
            now = datetime.now(timezone.utc).isoformat()
            conn.execute(
                "INSERT INTO catalogs (key, data_json, updated_at) VALUES (?, ?, ?)",
                ("master", json.dumps(DEFAULT_MASTER_CATALOGS, ensure_ascii=False), now),
            )
            conn.commit()
    finally:
        conn.close()


def list_budgets() -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT id, name, client, created_at, updated_at FROM budgets ORDER BY updated_at DESC"
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_budget(budget_id: int) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM budgets WHERE id = ?", (budget_id,)).fetchone()
        if not row:
            return None
        data = json.loads(row["data_json"])
        return {
            "id": row["id"],
            "name": row["name"],
            "client": row["client"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "data": data,
        }
    finally:
        conn.close()


def create_budget(data: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_conn()
    try:
        now = datetime.now(timezone.utc).isoformat()
        name = data.get("name", "Nuevo Presupuesto")
        client = data.get("client", "")
        cur = conn.execute(
            "INSERT INTO budgets (name, client, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (name, client, json.dumps(data, ensure_ascii=False), now, now),
        )
        conn.commit()
        return get_budget(cur.lastrowid)  # type: ignore
    finally:
        conn.close()


def update_budget(budget_id: int, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        now = datetime.now(timezone.utc).isoformat()
        name = data.get("name", "Presupuesto")
        client = data.get("client", "")
        cur = conn.execute(
            "UPDATE budgets SET name = ?, client = ?, data_json = ?, updated_at = ? WHERE id = ?",
            (name, client, json.dumps(data, ensure_ascii=False), now, budget_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            return None
        return get_budget(budget_id)
    finally:
        conn.close()


def duplicate_budget(budget_id: int) -> Optional[Dict[str, Any]]:
    existing = get_budget(budget_id)
    if not existing:
        return None
    data = dict(existing["data"])
    data["name"] = f"{data.get('name', 'Presupuesto')} (Copia)"
    return create_budget(data)


def delete_budget(budget_id: int) -> bool:
    conn = get_conn()
    try:
        cur = conn.execute("DELETE FROM budgets WHERE id = ?", (budget_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def get_master_catalogs() -> Dict[str, Any]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT data_json FROM catalogs WHERE key = 'master'").fetchone()
        if not row:
            return DEFAULT_MASTER_CATALOGS
        return json.loads(row["data_json"])
    finally:
        conn.close()


def update_master_catalogs(data: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_conn()
    try:
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT OR REPLACE INTO catalogs (key, data_json, updated_at) VALUES (?, ?, ?)",
            ("master", json.dumps(data, ensure_ascii=False), now),
        )
        conn.commit()
        return data
    finally:
        conn.close()
