# Plan de Migración y Respaldo — Valorizador Inspiratoria

## 1. Análisis: Plantilla Academia (`620,16 UF` vs `641,76 UF`)
La diferencia entre la plantilla **Academia Liderazgo Ejecutivo 2027** (`620,16 UF`) y la versión antigua (`641,76 UF`) se debe a:
- **Reajuste IPC CLP (`4,5%`)** aplicado sobre los ítems en CLP (kits, plataforma LMS, assessment 360°, catering y estructura fija) antes de convertir a UF.
- **Tasa de UF proyectada (`44.051,25 CLP`)** vs UF histórica menor en la versión antigua: al dividir costos CLP por una UF mayor, el componente CLP pesa menos en UF.
- **Estructura fija por Clase** (`Clase B 50%` vs `Clase C 75%`) según el umbral de variables en CLP.

## 2. Migración Idempotente
- `app/db.py` ejecuta `init_db()` al iniciar `uvicorn app.main:app`:
  - Crea/migra columnas (`share_token`, `status`, `reviewed_by`, `reviewed_at`) con `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` en PostgreSQL y `PRAGMA table_info` en SQLite.
  - Inserta por nombre único `BCH | Maestros gui 2027 v1`, `Inspiratoria | Academia Liderazgo Ejecutivo 2027 (Plantilla)` y `Saesa | Arquitectos de Aprendizaje` sin borrar ni duplicar registros existentes.

## 3. Respaldo JSON
Ejecutar:
```bash
PYTHONPATH=. python3 scripts/backup_budgets.py
```
Genera un archivo JSON con todas las valorizaciones vigentes sin modificar la base de datos.
