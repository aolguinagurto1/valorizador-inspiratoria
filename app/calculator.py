from typing import Dict, Any, Tuple


def determine_project_class(variables_clp: float, override: str | None = None) -> Tuple[str, float]:
    """
    Clase A <= 2M: 25%
    Clase B <= 7M: 50%
    Clase C <= 15M: 75%
    Clase D > 15M: 100%
    """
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
    reserve_rate = float(budget.get("reserve_rate", 0.10))
    milestones = max(int(budget.get("payment_milestones", 1) or 1), 1)

    # 1. Facilitators (UF)
    fac_uf = sum(
        float(item.get("uf", 0)) * float(item.get("qty", 1))
        for item in budget.get("facilitators", [])
    )
    fac_clp = fac_uf * uf_rate

    # 2. CLP categories
    av_clp = sum(
        float(item.get("clp", 0)) * float(item.get("qty", 1))
        for item in budget.get("audiovisual", [])
    )
    mat_clp = sum(
        float(item.get("clp", 0)) * float(item.get("qty", 1))
        for item in budget.get("materials", [])
    )
    rep_clp = sum(
        float(item.get("clp", 0)) * float(item.get("qty", 1))
        for item in budget.get("reports", [])
    )
    trv_clp = sum(
        float(item.get("clp", 0)) * float(item.get("qty", 1))
        for item in budget.get("travel", [])
    )
    cat_clp = sum(
        float(item.get("clp", 0)) * float(item.get("qty", 1))
        for item in budget.get("catering", [])
    )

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
    sw_monthly = sw_annual / sw_projects / 12.0
    sw_clp = sw_monthly * months

    str_annual = float(fixed_cfg.get("structure_annual", 91011432.68))
    str_projects = max(float(fixed_cfg.get("structure_projects", 10) or 10), 1.0)
    str_monthly = str_annual / str_projects / 12.0

    project_class, class_factor = determine_project_class(
        variables_clp, fixed_cfg.get("class_override")
    )
    str_clp = str_monthly * months * class_factor

    fijos_clp = sw_clp + str_clp
    fijos_uf = fijos_clp / uf_rate

    # 6. Precio Neto
    precio_neto_uf = (variables_uf + fijos_uf + reserva_uf) * (1.0 + markup)
    precio_neto_clp = precio_neto_uf * uf_rate

    # 7. Comisiones (Costos Venta)
    comm = budget.get("commissions", {})
    sale1_rate = float(comm.get("sale1_rate", 0.0))
    sale2_rate = float(comm.get("sale2_rate", 0.0))
    jp_rate = float(comm.get("jefe_proyecto", 0.0))
    coord_rate = float(comm.get("coordinacion", 0.0))
    fin_rate = float(comm.get("finanzas", 0.0))
    com_rate = float(comm.get("comunicaciones", 0.0))
    dg_rate = float(comm.get("diseno_grafico", 0.0))

    total_comm_rate = (
        sale1_rate + sale2_rate + jp_rate + coord_rate + fin_rate + com_rate + dg_rate
    )
    costos_venta_uf = total_comm_rate * precio_neto_uf
    costos_venta_clp = costos_venta_uf * uf_rate

    # 8. Precio Venta
    precio_venta_uf = precio_neto_uf + costos_venta_uf
    precio_venta_clp = precio_venta_uf * uf_rate

    # 9. Costo por participante & Margen
    costo_participante_uf = precio_venta_uf / participants
    costo_participante_clp = precio_venta_clp / participants

    margen_utilidad_uf = precio_neto_uf - variables_uf - fijos_uf
    margen_utilidad_clp = margen_utilidad_uf * uf_rate
    margen_pct_venta = (
        (margen_utilidad_uf / precio_venta_uf) * 100.0 if precio_venta_uf > 0 else 0.0
    )

    # Commission breakdown by milestones / months
    venta_comm_clp = (sale1_rate + sale2_rate) * precio_neto_clp
    ops_comm_clp = (jp_rate + coord_rate + fin_rate + com_rate + dg_rate) * precio_neto_clp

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
        "costo_participante": to_currencies(costo_participante_clp, costo_participante_uf),
        "margen_utilidad": {
            **to_currencies(margen_utilidad_clp, margen_utilidad_uf),
            "pct_precio_venta": round(margen_pct_venta, 2),
        },
    }
