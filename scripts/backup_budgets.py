import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from app.db import init_db, list_budgets, get_budget


def backup_all(output_path: str | None = None) -> str:
    init_db()
    items = []
    for row in list_budgets():
        full = get_budget(row["id"])
        if full:
            items.append(full)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    dest = Path(output_path or f"backup_budgets_{ts}.json")
    dest.write_text(json.dumps({"exported_at": ts, "count": len(items), "budgets": items}, ensure_ascii=False, indent=2), encoding="utf-8")
    return str(dest)


if __name__ == "__main__":
    out = backup_all(sys.argv[1] if len(sys.argv) > 1 else None)
    print(f"Respaldo generado en: {out}")
