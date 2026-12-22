from typing import Dict, List, Any

TAX_OPTIONS = [
    {"id": "BH_14_5", "label": "BH 14.5%", "rate": 0.145},
    {"id": "BH_15_25", "label": "BH 15.25%", "rate": 0.1525},
    {"id": "BH_16_75", "label": "BH 16.75%", "rate": 0.1675},
    {"id": "FACTURA_19", "label": "Factura (IVA 19%)", "rate": 0.19},
    {"id": "EXENTA", "label": "Exenta (0%)", "rate": 0.0},
]

FACILITATORS_CATALOG: List[Dict[str, Any]] = [
    {"code": "FAC01", "name": "Relatoría Online Edu", "uf": 2.5},
    {"code": "FAC02", "name": "Presencial Edu", "uf": 3.0},
    {"code": "FAC03", "name": "Online Suelta", "uf": 3.75},
    {"code": "FAC04", "name": "Presencial Suelta", "uf": 4.5},
    {"code": "FAC05", "name": "Masterclass Figura", "uf": 8.0},
    {"code": "FAC06", "name": "Taller Único", "uf": 8.0},
    {"code": "FAC07", "name": "RNDM Esp Online", "uf": 2.0},
    {"code": "FAC08", "name": "RNDM Rec Online", "uf": 1.2},
    {"code": "FAC09", "name": "RNDM Esp Pres", "uf": 2.5},
    {"code": "FAC10", "name": "RNDM Rec Pres", "uf": 2.0},
    {"code": "FAC11", "name": "Masterclass RNDM Pres", "uf": 4.0},
    {"code": "FAC12", "name": "Masterclass RNDM Online", "uf": 3.0},
    {"code": "FAC13", "name": "Panelista Pres", "uf": 8.0},
    {"code": "FAC14", "name": "Panelista Online", "uf": 4.0},
    {"code": "FAC15", "name": "Asesoría", "uf": 3.5},
    {"code": "FAC16", "name": "Coaching", "uf": 3.5},
    {"code": "FAC17", "name": "FeedBackDisc", "uf": 0.8},
    {"code": "FAC18", "name": "Disc", "uf": 0.5},
    {"code": "FAC19", "name": "Apoyo RNDM", "uf": 1.5},
    {"code": "FAC20", "name": "Taller esp", "uf": 6.0},
    {"code": "FAC21", "name": "Encuentro", "uf": 5.0},
    {"code": "FAC22", "name": "Contenido", "uf": 5.0},
    {"code": "FAC23", "name": "Charla N1", "uf": 8.0},
    {"code": "FAC24", "name": "Charla N2", "uf": 10.0},
    {"code": "FAC25", "name": "Charla N3", "uf": 12.0},
    {"code": "FAC26", "name": "Charla N4", "uf": 15.0},
    {"code": "FAC27", "name": "Charla N5", "uf": 20.0},
    {"code": "FAC28", "name": "BootCamp", "uf": 4.0},
    {"code": "FAC29", "name": "BootCamp Online", "uf": 3.0},
    {"code": "FAC30", "name": "Moderación", "uf": 2.5},
    {"code": "FAC31", "name": "Soporte Telefónico", "uf": 6.0},
    {"code": "FAC32", "name": "Apoyo Actividades", "uf": 2.0},
    {"code": "FAC33", "name": "Dinamización", "uf": 1.5},
]

def _build_av_catalog() -> List[Dict[str, Any]]:
    # AV01 - AV52 structured catalog ($180k - $890k)
    items = []
    tiers = [
        ("<=6", "c/Subt", "Sin Salida", "<1 min", False, 180000),
        ("<=6", "s/Subt", "Sin Salida", "<1 min", False, 160000),
        ("<=6", "c/Subt", "1 Salida", "1-3 min", False, 250000),
        ("<=6", "s/Subt", "1 Salida", "1-3 min", False, 220000),
        ("<=6", "c/Subt", "1 Jornada", "1-3 min", False, 320000),
        ("<=6", "c/Subt", "1 Jornada", "3-5 min", False, 380000),
        (">6", "c/Subt", "1 Salida", "1-3 min", False, 350000),
        (">6", "c/Subt", "1 Jornada", "3-5 min", False, 450000),
        (">6", "c/Subt", "1 Jornada", "3-5 min", True, 550000),
        ("<=5", "c/Subt", "Estudio", "1-3 min", False, 420000),
        (">5", "c/Subt", "Estudio", "3-5 min", False, 520000),
        ("estudio", "c/Subt", "Estudio", "25-30 min", False, 890000),
        ("estudio", "s/Subt", "Estudio", "25-30 min", False, 790000),
    ]
    for i in range(1, 53):
        t = tiers[(i - 1) % len(tiers)]
        code = f"AV{i:02d}"
        dron_txt = " + Dron" if t[4] else ""
        # Interpolate price between 180k and 890k if needed, keeping tier base
        price = t[5]
        items.append({
            "code": code,
            "name": f"{code} Video {t[0]} {t[1]} | {t[2]} | {t[3]}{dron_txt}",
            "videos": t[0],
            "subtitulos": t[1],
            "salida": t[2],
            "duracion": t[3],
            "dron": t[4],
            "clp": price,
        })
    return items

AUDIOVISUAL_CATALOG: List[Dict[str, Any]] = _build_av_catalog()

AUDIOVISUAL_EXTRAS: List[Dict[str, Any]] = [
    {"code": "AV_FOTO", "name": "Fotografía", "clp": 120000},
    {"code": "AV_IDENT", "name": "Identidad", "clp": 350000},
    {"code": "AV_LINEA", "name": "Línea gráfica", "clp": 260000},
    {"code": "AV_GRAFPRO", "name": "Gráfica Pro", "clp": 833000},
]

MATERIALES_CATALOG: List[Dict[str, Any]] = [
    {"code": "MAT01", "name": "Test DISC", "clp": 23392},
    {"code": "MAT02", "name": "Informe DISC", "clp": 40000},
    {"code": "MAT03", "name": "Certificados", "clp": 1428},
    {"code": "MAT04", "name": "Diplomas", "clp": 1500},
    {"code": "MAT05", "name": "Bitácoras", "clp": 11276},
    {"code": "MAT06", "name": "Mazos RNDM", "clp": 11900},
    {"code": "MAT07", "name": "Womanbits/Google/Genially", "clp": 23800},
    {"code": "MAT08", "name": "Canva", "clp": 16660},
    {"code": "MAT09", "name": "Impresión", "clp": 178500},
    {"code": "MAT10", "name": "Regalo", "clp": 8000},
]

INFORMES_CATALOG: List[Dict[str, Any]] = [
    {"code": "INF01", "name": "Sesión imagen", "clp": 350000},
    {"code": "INF02", "name": "Convocatoria", "clp": 150000},
]

VIAJES_CATALOG: List[Dict[str, Any]] = [
    {
        "code": "VIA01",
        "name": "Pack SCL-ANF 3d/2pax",
        "pasajes": 240000,
        "traslados": 40000,
        "airbnb": 180000,
        "viaticos": 90000,
        "auto": 0,
        "clp": 550000,
    },
    {
        "code": "VIA02",
        "name": "Pack SCL-IQQ 2d/2pax",
        "pasajes": 220000,
        "traslados": 40000,
        "airbnb": 120000,
        "viaticos": 60000,
        "auto": 0,
        "clp": 440000,
    },
    {
        "code": "VIA03",
        "name": "Pack SCL-BOG",
        "pasajes": 650000,
        "traslados": 80000,
        "airbnb": 300000,
        "viaticos": 150000,
        "auto": 0,
        "clp": 1180000,
    },
    {
        "code": "VIA04",
        "name": "Logística",
        "pasajes": 0,
        "traslados": 238000,
        "airbnb": 0,
        "viaticos": 0,
        "auto": 0,
        "clp": 238000,
    },
]

CATERING_CATALOG: List[Dict[str, Any]] = [
    {"code": "CAT01", "name": "Bebestibles", "clp": 35000},
    {"code": "CAT02", "name": "Coctelería", "clp": 150000},
]

DEFAULT_MASTER_CATALOGS: Dict[str, Any] = {
    "tax_options": TAX_OPTIONS,
    "facilitators": FACILITATORS_CATALOG,
    "audiovisual": AUDIOVISUAL_CATALOG,
    "audiovisual_extras": AUDIOVISUAL_EXTRAS,
    "materials": MATERIALES_CATALOG,
    "reports": INFORMES_CATALOG,
    "travel": VIAJES_CATALOG,
    "catering": CATERING_CATALOG,
}


def get_default_bch_budget() -> Dict[str, Any]:
    """
    Caso precargado exacto: "BCH | Maestros gui 2027 v1"
    - Participantes: 15, Meses: 6, Mark-up: 0.61, Reserva: 0.10
    - UF: 44051.25, USD: 1040, COP: 4.3052
    - Facilitadores: 204.75 UF (Inspiratoria Studio 53.3333333 UF x 3 = 160 UF + 44.75 UF)
    - AV + Materiales: $1.666.000 CLP
    - Informes: $350.000 CLP
    - Viajes/Logística: $238.000 CLP
    - Comisiones: Venta 1 Renovación 3.5% + Venta 2 0% + Educativo (JP 10%, Coord 3%, Finanzas 3%, Com 2.326819%, DG 1.5%) = 23.326819%
    """
    return {
        "name": "BCH | Maestros gui 2027 v1",
        "client": "Banco de Chile (BCH)",
        "participants": 15,
        "months": 6,
        "markup": 0.61,
        "reserve_rate": 0.10,
        "payment_milestones": 3,
        "rates": {
            "uf": 44051.25,
            "usd": 1040.0,
            "cop": 4.3052,
        },
        "commissions": {
            "sale1_type": "renovacion",
            "sale1_rate": 0.035,
            "sale2_rate": 0.0,
            "project_type": "educativo",
            "jefe_proyecto": 0.10,
            "coordinacion": 0.03,
            "finanzas": 0.03,
            "comunicaciones": 0.02326819,
            "diseno_grafico": 0.015,
        },
        "facilitators": [
            {"code": "LIBRE", "name": "Inspiratoria Studio", "uf": 53.3333333333, "qty": 3, "tax": "EXENTA"},
            {"code": "FAC01", "name": "Relatoría Online Edu", "uf": 2.5, "qty": 10, "tax": "BH_14_5"},
            {"code": "FAC02", "name": "Presencial Edu", "uf": 3.0, "qty": 5, "tax": "BH_14_5"},
            {"code": "FAC33", "name": "Dinamización", "uf": 1.5, "qty": 3.1666666667, "tax": "BH_14_5"},
        ],
        "audiovisual": [
            {"code": "AV_GRAFPRO", "name": "Gráfica Pro", "clp": 833000, "qty": 2, "tax": "FACTURA_19"},
        ],
        "materials": [],
        "reports": [
            {"code": "INF01", "name": "Sesión imagen", "clp": 350000, "qty": 1, "tax": "FACTURA_19"},
        ],
        "travel": [
            {"code": "VIA04", "name": "Logística", "clp": 238000, "qty": 1, "tax": "EXENTA"},
        ],
        "catering": [],
        "fixed_costs": {
            "software_annual": 5952000.0,
            "software_projects": 10,
            "structure_annual": 91011432.68,
            "structure_projects": 10,
            "class_override": None,
        },
    }
