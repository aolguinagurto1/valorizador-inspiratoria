from typing import Dict, Any, Tuple

BH_RATES_BY_YEAR = {2025: 0.145, 2026: 0.1525, 2027: 0.16, 2028: 0.17}


def determine_project_class(variables_clp: float, override: str | None = None) -> Tuple[str, float]:
    mapping = {"A": 0.25, "B": 0.50, "C": 0.75, "D": 1.00}
    if override and override in mapping:
        return override, mapping[override]
    if variables_clp <= 2_000_000:
        return "A", 0.25
    if variables_clp <= 7_000_000:
        return "B", 0.50
    if variables_clp <= 15_000_000:
        return "C", 0.75
    return "D", 1.00


def calculate_budget(budget: Dict[str, Any]) -> Dict[str, Any]:
    rates = budget.get("rates", {})
    uf_rate = float(rates.get("uf", 44051.25)) or 44051.25
    usd_rate = float(rates.get("usd", 1040.0)) or 1040.0
    cop_rate = float(rates.get("cop", 4.3052)) or 4.3052

    participants = max(int(budget.get("participants", 1) or 1), 1)
    months = max(float(budget.get("months", 1) or 1), 0.0)
    markup = float(budget.get("markup", 0.61))
    margin_mode = budget.get("margin_mode", "markup")
    reserve_rate = float(budget.get("reserve_rate", 0.10))
    milestones = max(int(budget.get("payment_milestones", 1) or 1), 1)

    clp_inflation_pct = float(budget.get("clp_inflation_pct", 0.0) or 0.0)
    clp_factor = 1.0 + (clp_inflation_pct / 100.0)

    execution_year = int(budget.get("execution_year", 2027) or 2027)
    bh_rate = BH_RATES_BY_YEAR.get(execution_year, 0.16)
    bh_gross_up = bool(budget.get("bh_gross_up", False))
    tax_regime = budget.get("tax_regime", "exento_otec")

    # 1. Facilitators (UF)
    fac_uf = 0.0
    total_fac_qty = 0.0
    for item in budget.get("facilitators", []):
        qty = float(item.get("qty", 1))
        total_fac_qty += qty
        u_uf = float(item.get("uf", 0))
        if bh_gross_up and str(item.get("tax", "")).startswith("BH_"):
            u_uf = u_uf / max(1.0 - bh_rate, 0.01)
        fac_uf += u_uf * qty
    fac_clp = fac_uf * uf_rate

    # 2. CLP categories (with optional IPC / CLP inflation adjustment)
    def sum_clp(key: str) -> float:
        raw = sum(float(i.get("clp", 0)) * float(i.get("qty", 1)) for i in budget.get(key, []))
        return raw * clp_factor

    av_clp = sum_clp("audiovisual")
    mat_clp = sum_clp("materials")
    rep_clp = sum_clp("reports")
    trv_clp = sum_clp("travel")
    cat_clp = sum_clp("catering")

    # 3. Variables
    variables_clp = fac_clp + av_clp + mat_clp + rep_clp + trv_clp + cat_clp
    variables_uf = variables_clp / uf_rate

    # 4. Reserva
    reserva_uf = reserve_rate * variables_uf
    reserva_clp = reserva_uf * uf_rate

    # 5. Costos Fijos
    fixed_cfg = budget.get("fixed_costs", {})
    sw_annual = float(fixed_cfg.get("software_annual", 5952000.0))
    sw_projects = max(float(fixed_cfg.get("software_projects", 10) or 10), 1.0)
    sw_clp = (sw_annual / sw_projects / 12.0) * months * clp_factor

    str_annual = float(fixed_cfg.get("structure_annual", 91011432.68))
    str_projects = max(float(fixed_cfg.get("structure_projects", 10) or 10), 1.0)
    str_monthly = str_annual / str_projects / 12.0

    project_class, class_factor = determine_project_class(variables_clp, fixed_cfg.get("class_override"))
    str_clp = str_monthly * months * class_factor * clp_factor

    fijos_clp = sw_clp + str_clp
    fijos_uf = fijos_clp / uf_rate

    # 6. Precio Neto
    costo_base_uf = variables_uf + fijos_uf + reserva_uf
    if margin_mode == "gross_margin":
        denom = max(1.0 - min(markup, 0.95), 0.05)
        precio_neto_uf = costo_base_uf / denom
    else:
        precio_neto_uf = costo_base_uf * (1.0 + markup)
    precio_neto_clp = precio_neto_uf * uf_rate

    # 7. Comisiones (Costos Venta)
    comm = budget.get("commissions", {})
    total_comm_rate = sum(
        float(comm.get(k, 0.0))
        for k in ("sale1_rate", "sale2_rate", "jefe_proyecto", "coordinacion", "finanzas", "comunicaciones", "diseno_grafico")
    )
    costos_venta_uf = total_comm_rate * precio_neto_uf
    costos_venta_clp = costos_venta_uf * uf_rate

    # 8. Precio Venta & Régimen Tributario
    precio_venta_uf = precio_neto_uf + costos_venta_uf
    precio_venta_clp = precio_venta_uf * uf_rate

    iva_rate = 0.19 if tax_regime == "afecto_iva" else 0.0
    iva_uf = precio_venta_uf * iva_rate
    iva_clp = precio_venta_clp * iva_rate
    precio_venta_con_iva_uf = precio_venta_uf + iva_uf
    precio_venta_con_iva_clp = precio_venta_clp + iva_clp

    # SENCE referential coverage (max ~5.000 CLP/hr * hours * pax, capped at 50% of total)
    sence_cov_clp = min(precio_venta_clp * 0.5, total_fac_qty * participants * 5000.0) if tax_regime == "exento_sence" else 0.0

    # 9. KPIs & Margen
    costo_participante_uf = precio_venta_uf / participants
    costo_participante_clp = precio_venta_clp / participants
    uf_per_hour_pax = (precio_venta_uf / (participants * max(total_fac_qty, 1.0))) if total_fac_qty > 0 else 0.0

    margen_utilidad_uf = precio_venta_uf - variables_uf - fijos_uf - reserva_uf - costos_venta_uf
    margen_utilidad_clp = margen_utilidad_uf * uf_rate
    margen_pct_venta = (margen_utilidad_uf / precio_venta_uf) * 100.0 if precio_venta_uf > 0 else 0.0

    venta_comm_clp = (float(comm.get("sale1_rate", 0.0)) + float(comm.get("sale2_rate", 0.0))) * precio_neto_clp
    ops_comm_clp = (total_comm_rate - float(comm.get("sale1_rate", 0.0)) - float(comm.get("sale2_rate", 0.0))) * precio_neto_clp

    def to_currencies(clp_val: float, uf_val: float) -> Dict[str, float]:
        return {
            "uf": round(uf_val, 4),
            "clp": round(clp_val, 2),
            "usd": round(clp_val / usd_rate, 2),
            "cop": round(clp_val * cop_rate, 2),
        }

    return {
        "breakdown": {
            "facilitadores": to_currencies(fac_clp, fac_uf),
            "audiovisual": to_currencies(av_clp, av_clp / uf_rate),
            "materiales": to_currencies(mat_clp, mat_clp / uf_rate),
            "informes": to_currencies(rep_clp, rep_clp / uf_rate),
            "viajes": to_currencies(trv_clp, trv_clp / uf_rate),
            "catering": to_currencies(cat_clp, cat_clp / uf_rate),
            "software": to_currencies(sw_clp, sw_clp / uf_rate),
            "estructura": to_currencies(str_clp, str_clp / uf_rate),
        },
        "project_class": project_class,
        "class_factor": class_factor,
        "total_comm_rate": round(total_comm_rate, 8),
        "bh_retention_rate": bh_rate,
        "tax_regime": tax_regime,
        "clp_inflation_pct": clp_inflation_pct,
        "uf_inflation_warning": bool(uf_rate > 40000 and clp_inflation_pct == 0 and (av_clp + mat_clp + rep_clp + trv_clp + cat_clp) > 0),
        "total_hours": round(total_fac_qty, 2),
        "uf_per_hour_participant": round(uf_per_hour_pax, 4),
        "sence_coverage_clp": round(sence_cov_clp, 2),
        "commissions_detail": {
            "venta_total_clp": round(venta_comm_clp, 2),
            "venta_por_hito_clp": round(venta_comm_clp / milestones, 2),
            "ops_total_clp": round(ops_comm_clp, 2),
            "ops_por_mes_clp": round(ops_comm_clp / max(months, 1.0), 2),
        },
        "variables": to_currencies(variables_clp, variables_uf),
        "reserva": to_currencies(reserva_clp, reserva_uf),
        "fijos": to_currencies(fijos_clp, fijos_uf),
        "precio_neto": to_currencies(precio_neto_clp, precio_neto_uf),
        "costos_venta": to_currencies(costos_venta_clp, costos_venta_uf),
        "precio_venta": to_currencies(precio_venta_clp, precio_venta_uf),
        "iva": to_currencies(iva_clp, iva_uf),
        "precio_venta_con_iva": to_currencies(precio_venta_con_iva_clp, precio_venta_con_iva_uf),
        "costo_participante": to_currencies(costo_participante_clp, costo_participante_uf),
        "margen_utilidad": {
            **to_currencies(margen_utilidad_clp, margen_utilidad_uf),
            "pct_precio_venta": round(margen_pct_venta, 2),
        },
    }


def evaluate_uf_freshness(uf_date_str: str, is_projected: bool = False) -> Dict[str, Any]:
    from datetime import datetime, date
    from zoneinfo import ZoneInfo

    if is_projected:
        return {"status": "projected", "age_days": 0, "blocked": False, "message": "UF proyectada explícitamente"}
    if not uf_date_str:
        return {"status": "unknown", "age_days": 0, "blocked": False, "message": "Fecha UF no especificada"}
    tz = ZoneInfo("America/Santiago")
    today_scl = datetime.now(tz).date()
    try:
        uf_date = date.fromisoformat(uf_date_str[:10])
    except ValueError:
        return {"status": "unknown", "age_days": 0, "blocked": False, "message": "Formato de fecha UF inválido"}
    age_days = (today_scl - uf_date).days
    if age_days > 3:
        return {
            "status": "blocked",
            "age_days": age_days,
            "blocked": True,
            "message": f"Valor UF desactualizado ({age_days} días en America/Santiago). Actualiza la UF del día o márcala como UF proyectada.",
        }
    if age_days >= 1:
        return {"status": "stale", "age_days": age_days, "blocked": False, "message": f"UF de hace {age_days} día(s)"}
    return {"status": "fresh", "age_days": 0, "blocked": False, "message": "UF al día (America/Santiago)"}


def check_commission_deviations(budget: Dict[str, Any]) -> Dict[str, Any]:
    comm = budget.get("commissions", {})
    com_pct = round(float(comm.get("comunicaciones", 0.02)) * 100.0, 4)
    dg_pct = round(float(comm.get("diseno_grafico", 0.015)) * 100.0, 4)
    diffs = []
    if abs(com_pct - 2.0) > 1e-4:
        diffs.append(f"Comunicaciones: {str(com_pct).replace('.', ',')}% (vigente: 2,00%)")
    if abs(dg_pct - 1.5) > 1e-4:
        diffs.append(f"Diseño Gráfico: {str(dg_pct).replace('.', ',')}% (vigente: 1,50%)")
    return {
        "has_deviation": len(diffs) > 0,
        "title": "Comisiones distintas a las reglas vigentes" if diffs else "",
        "details": diffs,
    }


def simulate_budget_adjustments(budget: Dict[str, Any]) -> Dict[str, Any]:
    calc = calculate_budget(budget)
    total_hours = float(calc.get("total_hours", 0.0))
    suggestions = []
    if total_hours > 1.0:
        max_cut = round(min(total_hours * 0.2, total_hours - 1.0), 1)
        if max_cut >= 0.5:
            suggestions.append(f"Reducir hasta {str(max_cut).replace('.', ',')} horas de facilitación (sobre {str(total_hours).replace('.', ',')} h totales)")
    # Only suggest moving to online for sessions that are NOT already online
    presencial_items = [
        it for it in budget.get("facilitators", [])
        if "online" not in str(it.get("name", "")).lower()
        and str(it.get("code", "")) not in ("FAC01", "FAC03", "FAC07", "FAC08", "FAC12", "FAC14", "FAC29")
    ]
    if presencial_items:
        suggestions.append(f"Pasar a modalidad online {len(presencial_items)} ítem(s) presencial(es) para ahorrar traslados/tarifa")
    return {"total_hours": total_hours, "suggestions": suggestions}


def format_real_cost_variance(budget: Dict[str, Any], calc: Dict[str, Any] | None = None) -> Dict[str, Any]:
    real_costs = budget.get("real_costs_clp")
    if real_costs is None or float(real_costs) <= 0:
        return {"has_real_costs": False, "label": "Sin costos reales registrados", "variance_clp": None}
    c = calc or calculate_budget(budget)
    diff = float(real_costs) - float(c["variables"]["clp"])
    return {"has_real_costs": True, "label": f"${round(diff):,}".replace(",", "."), "variance_clp": round(diff, 2)}
