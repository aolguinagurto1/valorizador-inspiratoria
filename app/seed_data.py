from typing import Any, Dict, List

EXTRA_FACILITATORS: List[Dict[str, Any]] = [
    {"code": "FAC34", "name": "Socio / Director de Proyecto Senior", "uf": 6.0},
    {"code": "FAC35", "name": "Facilitador Senior Ejecutivo (C-Level / Directorio)", "uf": 5.5},
    {"code": "FAC36", "name": "Facilitador Titular / Relator Especialista", "uf": 4.0},
    {"code": "FAC37", "name": "Co-facilitador / Coach Grupal", "uf": 2.5},
    {"code": "FAC38", "name": "Coach Ejecutivo Individual (1:1)", "uf": 3.5},
    {"code": "FAC39", "name": "Diseñador Instruccional Senior / Arquitecto de Aprendizaje", "uf": 3.0},
    {"code": "FAC40", "name": "Coordinación Académica y PMO de Programa", "uf": 1.8},
    {"code": "FAC41", "name": "Soporte Técnico / Productor Aula Zoom-Teams", "uf": 1.2},
]

EXTRA_CATALOG_ITEMS: Dict[str, List[Dict[str, Any]]] = {
    "audiovisual": [
        {
            "code": "AV_STREAM",
            "name": "Producción Audiovisual & Streaming HD (jornada)",
            "videos": "estudio",
            "subtitulos": "s/Subt",
            "salida": "1 Jornada",
            "duracion": "25-30 min",
            "dron": False,
            "clp": 650000,
        },
    ],
    "catering": [
        {"code": "CAT03", "name": "Salón Hotelero / Centro de Eventos Corporativo (jornada)", "clp": 850000},
        {"code": "CAT04", "name": "Coffee Break Ejecutivo / Catering por persona", "clp": 18500},
    ],
    "materials": [
        {"code": "MAT11", "name": "Kit Bienvenida & Merchandising Participante (cuaderno, lápiz, credencial)", "clp": 22000},
        {"code": "MAT12", "name": "Impresión Manuales / Workbooks Full Color", "clp": 14500},
        {"code": "MAT13", "name": "Plataforma LMS / Licencias Digitales & IA por participante", "clp": 28000},
    ],
    "reports": [
        {"code": "INF03", "name": "Diagnóstico / Assessment Psicométrico o 360° por participante", "clp": 45000},
    ],
    "travel": [
        {
            "code": "VIA05",
            "name": "Traslados y Viáticos Región (día/equipo)",
            "pasajes": 0,
            "traslados": 80000,
            "airbnb": 0,
            "viaticos": 100000,
            "auto": 0,
            "clp": 180000,
        },
    ],
}


def get_academia_liderazgo_2027_template() -> Dict[str, Any]:
    return {
        "name": "Inspiratoria | Academia Liderazgo Ejecutivo 2027 (Plantilla)",
        "client": "Cliente Corporativo (Plantilla)",
        "participants": 25,
        "months": 4,
        "markup": 0.61,
        "margin_mode": "markup",
        "reserve_rate": 0.10,
        "payment_milestones": 3,
        "clp_inflation_pct": 4.5,
        "execution_year": 2027,
        "bh_gross_up": False,
        "tax_regime": "exento_otec",
        "validity_days": 30,
        "contract_currency": "UF",
        "billing_milestones": "40% inicio · 30% intermedio · 30% cierre",
        "rates": {"uf": 44051.25, "usd": 1040.0, "cop": 4.3052},
        "commissions": {
            "sale1_type": "nuevo",
            "sale1_rate": 0.07,
            "sale2_rate": 0.0,
            "project_type": "educativo",
            "jefe_proyecto": 0.10,
            "coordinacion": 0.03,
            "finanzas": 0.03,
            "comunicaciones": 0.02,
            "diseno_grafico": 0.015,
        },
        "facilitators": [
            {"code": "FAC34", "name": "Socio / Director de Proyecto Senior", "uf": 6.0, "qty": 6, "tax": "BH_16_75"},
            {"code": "FAC35", "name": "Facilitador Senior Ejecutivo (C-Level / Directorio)", "uf": 5.5, "qty": 12, "tax": "BH_16_75"},
            {"code": "FAC38", "name": "Coach Ejecutivo Individual (1:1)", "uf": 3.5, "qty": 10, "tax": "BH_16_75"},
            {"code": "FAC40", "name": "Coordinación Académica y PMO de Programa", "uf": 1.8, "qty": 16, "tax": "BH_16_75"},
        ],
        "audiovisual": [],
        "materials": [
            {"code": "MAT11", "name": "Kit Bienvenida & Merchandising Participante (cuaderno, lápiz, credencial)", "clp": 22000, "qty": 25, "tax": "FACTURA_19"},
            {"code": "MAT13", "name": "Plataforma LMS / Licencias Digitales & IA por participante", "clp": 28000, "qty": 25, "tax": "FACTURA_19"},
        ],
        "reports": [
            {"code": "INF03", "name": "Diagnóstico / Assessment Psicométrico o 360° por participante", "clp": 45000, "qty": 25, "tax": "FACTURA_19"},
        ],
        "travel": [],
        "catering": [
            {"code": "CAT04", "name": "Coffee Break Ejecutivo / Catering por persona", "clp": 18500, "qty": 25, "tax": "FACTURA_19"},
        ],
        "fixed_costs": {
            "software_annual": 5952000.0,
            "software_projects": 10,
            "structure_annual": 91011432.68,
            "structure_projects": 10,
            "class_override": None,
        },
    }


def get_saesa_arquitectos_template() -> Dict[str, Any]:
    return {
        "name": "Saesa | Arquitectos de Aprendizaje",
        "client": "Saesa",
        "participants": 20,
        "months": 2,
        "markup": 0.61,
        "margin_mode": "markup",
        "reserve_rate": 0.10,
        "payment_milestones": 2,
        "clp_inflation_pct": 0.0,
        "execution_year": 2027,
        "bh_gross_up": False,
        "tax_regime": "exento_otec",
        "validity_days": 30,
        "contract_currency": "UF",
        "billing_milestones": "50% inicio · 50% cierre",
        "rates": {"uf": 44051.25, "usd": 1040.0, "cop": 4.3052},
        "commissions": {
            "sale1_type": "antiguo",
            "sale1_rate": 0.05,
            "sale2_rate": 0.0,
            "project_type": "educativo",
            "jefe_proyecto": 0.10,
            "coordinacion": 0.03,
            "finanzas": 0.03,
            "comunicaciones": 0.02,
            "diseno_grafico": 0.015,
        },
        "facilitators": [
            {"code": "FAC01", "name": "Relatoría Online Edu", "uf": 2.5, "qty": 14, "tax": "BH_15_25"},
            {"code": "FAC02", "name": "Presencial Edu", "uf": 3.0, "qty": 4, "tax": "BH_15_25"},
        ],
        "audiovisual": [],
        "materials": [],
        "reports": [],
        "travel": [],
        "catering": [],
        "fixed_costs": {
            "software_annual": 5952000.0,
            "software_projects": 10,
            "structure_annual": 91011432.68,
            "structure_projects": 10,
            "class_override": None,
        },
    }
