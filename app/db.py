import json
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.calculator import calculate_budget
from app.catalogs import DEFAULT_MASTER_CATALOGS, get_default_bch_budget
from app.seed_data import (
    EXTRA_CATALOG_ITEMS,
    EXTRA_FACILITATORS,
    get_academia_liderazgo_2027_template,
    get_saesa_arquitectos_template,
)

SCHEMA_NAME = "valorizador_inspiratoria"


def _get_pg_url() -> str:
    url = os.environ.get("DATABASE_URL", "").strip()
    if url.startswith("postgres://") or url.startswith("postgresql://"):
        return url
    return ""


def _resolve_sqlite_path() -> str:
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if db_url.startswith("sqlite:///"):
        return db_url.replace("sqlite:///", "", 1)
    if db_url.startswith("sqlite://"):
        return db_url.replace("sqlite://", "", 1)
    return os.environ.get("SQLITE_PATH", "valorizador.db")


IS_POSTGRES = bool(_get_pg_url())


def get_conn():
    if IS_POSTGRES:
        import psycopg
        from psycopg.rows import dict_row
        conn = psycopg.connect(_get_pg_url(), row_factory=dict_row)
        conn.execute(f"SET search_path TO {SCHEMA_NAME}")
        return conn
    conn = sqlite3.connect(_resolve_sqlite_path())
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    if IS_POSTGRES:
        import psycopg
        with psycopg.connect(_get_pg_url()) as conn:
            conn.execute(f"CREATE SCHEMA IF NOT EXISTS {SCHEMA_NAME}")
            conn.execute(f"SET search_path TO {SCHEMA_NAME}")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS budgets (
                    id SERIAL PRIMARY KEY,
                    name TEXT NOT NULL,
                    client TEXT NOT NULL DEFAULT '',
                    share_token TEXT UNIQUE,
                    status TEXT NOT NULL DEFAULT 'Borrador',
                    reviewed_by TEXT NOT NULL DEFAULT '',
                    reviewed_at TEXT NOT NULL DEFAULT '',
                    data_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            # Idempotent migrations for pre-existing Postgres tables
            conn.execute("ALTER TABLE budgets ADD COLUMN IF NOT EXISTS client TEXT NOT NULL DEFAULT ''")
            conn.execute("ALTER TABLE budgets ADD COLUMN IF NOT EXISTS share_token TEXT")
            conn.execute("ALTER TABLE budgets ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Borrador'")
            conn.execute("ALTER TABLE budgets ADD COLUMN IF NOT EXISTS reviewed_by TEXT NOT NULL DEFAULT ''")
            conn.execute("ALTER TABLE budgets ADD COLUMN IF NOT EXISTS reviewed_at TEXT NOT NULL DEFAULT ''")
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
    else:
        conn = get_conn()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS budgets (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    client TEXT NOT NULL DEFAULT '',
                    share_token TEXT UNIQUE,
                    data_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            # Idempotent migration for existing SQLite DBs
            cols = [r["name"] for r in conn.execute("PRAGMA table_info(budgets)").fetchall()]
            if "share_token" not in cols:
                conn.execute("ALTER TABLE budgets ADD COLUMN share_token TEXT")
            if "status" not in cols:
                conn.execute("ALTER TABLE budgets ADD COLUMN status TEXT NOT NULL DEFAULT 'Borrador'")
            if "reviewed_by" not in cols:
                conn.execute("ALTER TABLE budgets ADD COLUMN reviewed_by TEXT NOT NULL DEFAULT ''")
            if "reviewed_at" not in cols:
                conn.execute("ALTER TABLE budgets ADD COLUMN reviewed_at TEXT NOT NULL DEFAULT ''")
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
        finally:
            conn.close()

    # Seed if empty
    conn = get_conn()
    try:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM budgets").fetchone()
        count = row["cnt"] if isinstance(row, dict) else row[0]
        if count == 0:
            now = datetime.now(timezone.utc).isoformat()
            bch = get_default_bch_budget()
            token = secrets.token_urlsafe(12)
            q = (
                "INSERT INTO budgets (name, client, share_token, data_json, created_at, updated_at) VALUES (%s, %s, %s, %s, %s, %s)"
                if IS_POSTGRES
                else "INSERT INTO budgets (name, client, share_token, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
            )
            conn.execute(q, (bch["name"], bch["client"], token, json.dumps(bch, ensure_ascii=False), now, now))
            conn.commit()

        crow = conn.execute("SELECT COUNT(*) AS cnt FROM catalogs").fetchone()
        cat_count = crow["cnt"] if isinstance(crow, dict) else crow[0]
        if cat_count == 0:
            now = datetime.now(timezone.utc).isoformat()
            q = (
                "INSERT INTO catalogs (key, data_json, updated_at) VALUES (%s, %s, %s)"
                if IS_POSTGRES
                else "INSERT INTO catalogs (key, data_json, updated_at) VALUES (?, ?, ?)"
            )
            conn.execute(q, ("master", json.dumps(DEFAULT_MASTER_CATALOGS, ensure_ascii=False), now))
            conn.commit()

        # Idempotent merge of extra master catalog items by code
        crow_data = conn.execute("SELECT data_json FROM catalogs WHERE key = 'master'").fetchone()
        if crow_data:
            raw_json = crow_data["data_json"] if isinstance(crow_data, dict) else crow_data[0]
            master = json.loads(raw_json)
            changed = False
            fac_codes = {x.get("code") for x in master.get("facilitators", [])}
            for item in EXTRA_FACILITATORS:
                if item["code"] not in fac_codes:
                    master.setdefault("facilitators", []).append(item)
                    fac_codes.add(item["code"])
                    changed = True
            for cat_key, items in EXTRA_CATALOG_ITEMS.items():
                existing_codes = {x.get("code") for x in master.get(cat_key, [])}
                for item in items:
                    if item["code"] not in existing_codes:
                        master.setdefault(cat_key, []).append(item)
                        existing_codes.add(item["code"])
                        changed = True
            if changed:
                now = datetime.now(timezone.utc).isoformat()
                uq = (
                    "UPDATE catalogs SET data_json = %s, updated_at = %s WHERE key = 'master'"
                    if IS_POSTGRES
                    else "UPDATE catalogs SET data_json = ?, updated_at = ? WHERE key = 'master'"
                )
                conn.execute(uq, (json.dumps(master, ensure_ascii=False), now))
                conn.commit()

        # Idempotent seed of second 2027 corporate template & Saesa
        for tpl in (get_academia_liderazgo_2027_template(), get_saesa_arquitectos_template()):
            p = _ph()
            exists_row = conn.execute(f"SELECT id FROM budgets WHERE name = {p}", (tpl["name"],)).fetchone()
            if not exists_row:
                now = datetime.now(timezone.utc).isoformat()
                token = secrets.token_urlsafe(12)
                iq = (
                    "INSERT INTO budgets (name, client, share_token, data_json, created_at, updated_at) VALUES (%s, %s, %s, %s, %s, %s)"
                    if IS_POSTGRES
                    else "INSERT INTO budgets (name, client, share_token, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
                )
                conn.execute(iq, (tpl["name"], tpl["client"], token, json.dumps(tpl, ensure_ascii=False), now, now))
                conn.commit()
    finally:
        conn.close()


def _ph() -> str:
    return "%s" if IS_POSTGRES else "?"


def list_budgets() -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT id, name, client, share_token, status, reviewed_by, reviewed_at, data_json, created_at, updated_at FROM budgets ORDER BY CASE WHEN name = 'BCH | Maestros gui 2027 v1' THEN 0 ELSE 1 END, updated_at DESC"
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            data = json.loads(d.pop("data_json"))
            calc = calculate_budget(data)
            d["precio_venta_uf"] = calc["precio_venta"]["uf"]
            d["precio_venta_clp"] = calc["precio_venta"]["clp"]
            d["margen_pct"] = calc["margen_utilidad"]["pct_precio_venta"]
            out.append(d)
        return out
    finally:
        conn.close()


def _row_to_budget(row: Any) -> Optional[Dict[str, Any]]:
    if not row:
        return None
    r = dict(row)
    return {
        "id": r["id"],
        "name": r["name"],
        "client": r["client"],
        "share_token": r.get("share_token") or "",
        "status": r.get("status") or "Borrador",
        "reviewed_by": r.get("reviewed_by") or "",
        "reviewed_at": r.get("reviewed_at") or "",
        "created_at": r["created_at"],
        "updated_at": r["updated_at"],
        "data": json.loads(r["data_json"]),
    }


def get_budget(budget_id: int) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        row = conn.execute(f"SELECT * FROM budgets WHERE id = {_ph()}", (budget_id,)).fetchone()
        b = _row_to_budget(row)
        if b and not b["share_token"]:
            token = secrets.token_urlsafe(12)
            conn.execute(f"UPDATE budgets SET share_token = {_ph()} WHERE id = {_ph()}", (token, budget_id))
            conn.commit()
            b["share_token"] = token
        return b
    finally:
        conn.close()


def get_budget_by_share_token(token: str) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        row = conn.execute(f"SELECT * FROM budgets WHERE share_token = {_ph()}", (token,)).fetchone()
        return _row_to_budget(row)
    finally:
        conn.close()


def create_budget(data: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_conn()
    try:
        now = datetime.now(timezone.utc).isoformat()
        name = data.get("name", "Nuevo Presupuesto")
        client = data.get("client", "")
        token = secrets.token_urlsafe(12)
        p = _ph()
        if IS_POSTGRES:
            row = conn.execute(
                f"INSERT INTO budgets (name, client, share_token, data_json, created_at, updated_at) VALUES ({p}, {p}, {p}, {p}, {p}, {p}) RETURNING id",
                (name, client, token, json.dumps(data, ensure_ascii=False), now, now),
            ).fetchone()
            conn.commit()
            new_id = row["id"]
        else:
            cur = conn.execute(
                f"INSERT INTO budgets (name, client, share_token, data_json, created_at, updated_at) VALUES ({p}, {p}, {p}, {p}, {p}, {p})",
                (name, client, token, json.dumps(data, ensure_ascii=False), now, now),
            )
            conn.commit()
            new_id = cur.lastrowid
        return get_budget(new_id)  # type: ignore
    finally:
        conn.close()


def update_budget(budget_id: int, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        now = datetime.now(timezone.utc).isoformat()
        name = data.get("name", "Presupuesto")
        client = data.get("client", "")
        status = data.get("status")
        reviewed_by = data.get("reviewed_by")
        reviewed_at = data.get("reviewed_at")
        p = _ph()
        if status is not None:
            cur = conn.execute(
                f"UPDATE budgets SET name = {p}, client = {p}, status = {p}, reviewed_by = {p}, reviewed_at = {p}, data_json = {p}, updated_at = {p} WHERE id = {p}",
                (name, client, status, reviewed_by or "", reviewed_at or "", json.dumps(data, ensure_ascii=False), now, budget_id),
            )
        else:
            cur = conn.execute(
                f"UPDATE budgets SET name = {p}, client = {p}, data_json = {p}, updated_at = {p} WHERE id = {p}",
                (name, client, json.dumps(data, ensure_ascii=False), now, budget_id),
            )
        conn.commit()
        if cur.rowcount == 0:
            return None
        return get_budget(budget_id)
    finally:
        conn.close()


def update_budget_status(budget_id: int, status: str, reviewed_by: str = "") -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        now = datetime.now(timezone.utc).isoformat()
        p = _ph()
        rev_at = now if reviewed_by else ""
        cur = conn.execute(
            f"UPDATE budgets SET status = {p}, reviewed_by = {p}, reviewed_at = {p}, updated_at = {p} WHERE id = {p}",
            (status, reviewed_by, rev_at, now, budget_id),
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
        cur = conn.execute(f"DELETE FROM budgets WHERE id = {_ph()}", (budget_id,))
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
        p = _ph()
        if IS_POSTGRES:
            conn.execute(
                f"INSERT INTO catalogs (key, data_json, updated_at) VALUES ('master', {p}, {p}) ON CONFLICT (key) DO UPDATE SET data_json = EXCLUDED.data_json, updated_at = EXCLUDED.updated_at",
                (json.dumps(data, ensure_ascii=False), now),
            )
        else:
            conn.execute(
                f"INSERT OR REPLACE INTO catalogs (key, data_json, updated_at) VALUES ('master', {p}, {p})",
                (json.dumps(data, ensure_ascii=False), now),
            )
        conn.commit()
        return data
    finally:
        conn.close()
