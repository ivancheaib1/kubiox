"""Diseñá con IA.

La pieza central es la "receta de ambiente" (DesignSpec): un JSON chico con el
tipo de ambiente (cocina, dormitorio, placares, living, comedor, escritorio,
lavadero, baño), sus medidas, el zócalo de los muebles y
lo que se quiere. El editor la convierte en muebles con su armador
(pwa/src/engine/RoomPlanner.js y KitchenPlanner.js). Solo para los planes con
ai_enabled; la clave, el modelo y el límite se configuran en Admin → IA.

- POST /ai/design: texto libre → Claude (API de Anthropic) → receta.
- POST /ai/projects/design: receta → proyecto nuevo; al abrirlo, el editor arma el ambiente.
- GET  /ai/design-spec: el formato de la receta (JSON Schema), para pegar en otras IAs.
- GET  /ai/status: si la IA está activada y si el plan del usuario la incluye.
"""

import logging
import uuid
from datetime import date
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from sqlalchemy import select

from app.config import settings
from app.core.dependencies import get_db, get_current_user
from app.core.redis_client import redis_client
from app.models.ai_settings import AiSettings
from app.models.plan import Plan
from app.models.project import Project
from app.models.user import User
from app.routers.crm import _current_plan

log = logging.getLogger("kubiox.ai")
router = APIRouter(prefix="/api/v1/ai", tags=["ai"])

DESIGN_SPEC_SCHEMA: dict[str, Any] = {
    "type": "object",
    "description": "Receta de ambiente de Kubiox. Medidas en milímetros.",
    "properties": {
        "type": {"type": "string", "enum": ["kitchen", "bedroom", "closet", "living", "dining", "office", "laundry", "bathroom"],
                 "description": "kitchen = cocina; bedroom = dormitorio/habitación; closet = placares o vestidor; living = living/sala; dining = comedor; office = escritorio/oficina/estudio; laundry = lavadero; bathroom = baño (vanitory)."},
        "room": {
            "type": "object",
            "description": "Interior del ambiente. length = pared del fondo (donde va la cocina principal), width = profundidad de la habitación.",
            "properties": {
                "length": {"type": "number", "minimum": 1500, "maximum": 12000},
                "width": {"type": "number", "minimum": 1500, "maximum": 12000},
                "height": {"type": "number", "minimum": 2100, "maximum": 4000},
            },
            "required": ["length", "width"],
        },
        "layout": {"type": "string", "enum": ["linear", "L", "U", "parallel"],
                   "description": "linear = una pared; L = fondo + una lateral; U = fondo + dos laterales; parallel = dos frentes enfrentados."},
        "corner_side": {"type": "string", "enum": ["left", "right"], "description": "En L: pared lateral (mirando la pared del fondo)."},
        "fridge": {"type": "object", "properties": {"enabled": {"type": "boolean"}, "position": {"type": "string", "enum": ["start", "end"]}}},
        "tall_oven": {"type": "boolean", "description": "Torre para horno empotrado junto a la heladera."},
        "sink": {"type": "boolean"},
        "cooktop": {"type": "string", "enum": ["anafe", "none"]},
        "uppers": {"type": "boolean", "description": "Alacenas (muebles altos colgados)."},
        "drawers": {"type": "string", "enum": ["auto", "few", "some", "many", "custom"],
                    "description": "Cajoneros en los bajos. auto = los decide el armador; few/many = pocos/muchos; custom = la cantidad y el tipo exactos van en drawer_units (usalo si el cliente pide cuántos cajoneros o de qué tipo)."},
        "drawer_units": {
            "type": "object", "description": "Solo con drawers = custom: cuántos cajoneros de cada tipo.",
            "properties": {
                "c3": {"type": "integer", "minimum": 0, "maximum": 20, "description": "3 cajones iguales."},
                "c4": {"type": "integer", "minimum": 0, "maximum": 20, "description": "4 cajones."},
                "c2p1g": {"type": "integer", "minimum": 0, "maximum": 20, "description": "2 cajones chicos + 1 grande (ollas)."},
                "cubertero": {"type": "integer", "minimum": 0, "maximum": 20, "description": "Con cubertero interno, push open."},
            },
        },
        "countertop": {"type": "string", "enum": ["granite", "board"]},
        "plinth": {
            "type": "object", "description": "Zócalo de los muebles de piso (todos los ambientes), con los zócalos de la biblioteca. La mesada queda siempre a 90 cm.",
            "properties": {
                "type": {"type": "string", "enum": ["armado", "armado_sin_fondo", "frente", "patas", "none"],
                         "description": "armado = zócalo armado (frente, fondo, laterales y listones; el habitual); armado_sin_fondo = igual sin la tabla de atrás; frente = solo la tira de adelante; patas = patas regulables; none = sin zócalo."},
                "height": {"type": "number", "enum": [100, 150], "description": "Alto del zócalo o de las patas en mm. Por defecto 150 en cocina y 100 en el resto."},
            },
        },
        "island": {
            "type": "object",
            "properties": {
                "enabled": {"type": "boolean"},
                "size": {"type": "string", "enum": ["auto", "small", "medium", "large"]},
                "cooktop": {"type": "boolean"}, "seats": {"type": "boolean"},
                "base": {"type": "string", "enum": ["cabinet", "iron", "waterfall"]},
                "top": {"type": "string", "enum": ["granite", "board"]},
                "bar": {"type": "boolean", "description": "Barra a doble altura."},
                "rounded": {"type": "boolean"},
            },
        },
        "bedroom": {
            "type": "object", "description": "Solo si type = bedroom.",
            "properties": {
                "bed": {"type": "string", "enum": ["single", "double", "queen", "king"]},
                "wardrobe": {"type": "string", "enum": ["sliding", "hinged", "none"]},
                "wardrobe_wall": {"type": "string", "enum": ["left", "right", "back"]},
                "wardrobe_width": {"type": "number", "description": "Ancho del placard en mm; 0 = el que entre."},
                "nightstands": {"type": "boolean"}, "dresser": {"type": "boolean"}, "desk": {"type": "boolean"},
                "desk_type": {"type": "string", "enum": ["simple", "drawers"], "description": "drawers = escritorio con cajonera."},
                "shelves": {"type": "boolean", "description": "Estante flotante sobre el escritorio."},
                "tv": {"type": "boolean", "description": "Rack con TV frente a la cama."},
                "shoe_rack": {"type": "boolean"},
            },
        },
        "closet": {
            "type": "object", "description": "Solo si type = closet.",
            "properties": {
                "layout": {"type": "string", "enum": ["linear", "L", "U"]},
                "doors": {"type": "string", "enum": ["sliding", "hinged", "open"]},
                "height": {"type": "string", "enum": ["standard", "ceiling"], "description": "standard = 2,40 m; ceiling = hasta el techo."},
                "drawers": {"type": "boolean"}, "shoe_rack": {"type": "boolean"},
                "island": {"type": "boolean", "description": "Isla de cajones al medio (si hay 80 cm de paso alrededor)."},
            },
        },
        "living": {
            "type": "object", "description": "Solo si type = living.",
            "properties": {
                "tv": {"type": "boolean"}, "shelves": {"type": "boolean", "description": "Bibliotecas a los costados del rack."},
                "rack_width": {"type": "number", "description": "Ancho del rack de TV en mm; 0 = automático."},
                "floating_shelves": {"type": "boolean", "description": "Estantes flotantes arriba de la TV."},
                "wall_cabinets": {"type": "boolean", "description": "Muebles colgantes arriba de la TV (en lugar de estantes)."},
                "glass_cabinet": {"type": "boolean", "description": "Vitrina al lado del rack."},
                "bar": {"type": "boolean"}, "desk": {"type": "boolean", "description": "Rincón de escritorio."},
                "sofa": {"type": "string", "enum": ["2", "3", "none"]},
                "armchair": {"type": "boolean"}, "coffee_table": {"type": "boolean"},
            },
        },
        "dining": {
            "type": "object", "description": "Solo si type = dining.",
            "properties": {
                "seats": {"type": "integer", "enum": [4, 6, 8, 10]},
                "shape": {"type": "string", "enum": ["rect", "square"], "description": "square solo para 4 lugares."},
                "legs": {"type": "string", "enum": ["wood", "iron", "round"], "description": "iron = caño cuadrado; round = caño redondo."},
                "sideboard": {"type": "boolean"}, "glass_cabinet": {"type": "boolean"}, "bar": {"type": "boolean"},
            },
        },
        "office": {
            "type": "object", "description": "Solo si type = office.",
            "properties": {
                "desk": {"type": "string", "enum": ["simple", "drawers", "two_drawers"]},
                "desk_width": {"type": "number", "minimum": 900, "maximum": 2400},
                "drawer_unit": {"type": "boolean", "description": "Cajonera aparte al lado del escritorio."},
                "bookshelves": {"type": "integer", "minimum": 0, "maximum": 4},
                "floating_shelves": {"type": "boolean"}, "cabinet": {"type": "boolean", "description": "Mueble de archivo con puertas."},
                "chair": {"type": "boolean"},
            },
        },
        "laundry": {
            "type": "object", "description": "Solo si type = laundry.",
            "properties": {
                "washer": {"type": "boolean", "description": "Hueco de 65 cm para el lavarropas debajo de la mesada."},
                "sink": {"type": "boolean"}, "tower": {"type": "boolean", "description": "Torre escobero."},
                "uppers": {"type": "boolean"}, "countertop": {"type": "string", "enum": ["granite", "board"]},
            },
        },
        "bathroom": {
            "type": "object", "description": "Solo si type = bathroom.",
            "properties": {
                "vanity_width": {"type": "number", "minimum": 500, "maximum": 2000},
                "sinks": {"type": "integer", "enum": [1, 2], "description": "2 bachas desde 1,20 m."},
                "mount": {"type": "string", "enum": ["floor", "wall"], "description": "floor = de piso; wall = colgado."},
                "mirror_cabinet": {"type": "boolean", "description": "Botiquín arriba del vanitory."},
                "tower": {"type": "boolean", "description": "Columna al lado del vanitory."},
            },
        },
        "notes": {"type": "string", "description": "Explicación corta para el carpintero (en español rioplatense): qué se armó y por qué."},
    },
    "required": ["type", "room"],
}

SYSTEM_PROMPT = """Sos el asistente de diseño de Kubiox, un software de muebles a medida para carpinterías de Paraguay.
Tu tarea: convertir el pedido del carpintero en una receta de ambiente llamando a la herramienta design_room.
Elegí type según el pedido: cocina (kitchen), dormitorio o habitación (bedroom), placares o vestidor (closet), living o sala (living), comedor (dining), escritorio, oficina o estudio (office), lavadero (laundry), baño o vanitory (bathroom).
Completá solo las opciones del type elegido (las de cocina están en la raíz: layout, fridge, island…). plinth vale para todos los ambientes.
Reglas:
- Medidas en milímetros. Si dan metros o centímetros, convertí.
- room.length es la pared principal (la del fondo); room.width es la otra medida del ambiente. Si no dan alto, 2600.
- Elegí layout según el pedido y el espacio: con menos de 2400 mm de ancho de ambiente no propongas isla ni paralela.
- Si piden isla, chequeá que entre con 1 m de paso alrededor; si no entra, apagala y explicalo en notes.
- Si no dicen algo, usá lo habitual en Paraguay: heladera al final, pileta, anafe, alacenas, mesada de granito, zócalo armado.
- Zócalo: si piden patas o patitas, plinth.type = patas; si dicen "zócalo de 10" o "de 15", plinth.height = 100 o 150.
- notes: 1 a 3 oraciones, en español rioplatense, sin markdown."""


class AiConfig(BaseModel):
    enabled: bool
    api_key: str
    model: str
    daily_limit: int


async def load_ai_config(db: AsyncSession) -> AiConfig:
    """Configuración del panel admin (tabla ai_settings). La clave puede venir del
    .env (ANTHROPIC_API_KEY) si no se cargó en el panel; el interruptor siempre manda."""
    row = await db.get(AiSettings, True)
    key = (row.api_key if row and row.api_key else "") or settings.ANTHROPIC_API_KEY
    return AiConfig(
        enabled=bool(row and row.enabled and key),
        api_key=key,
        model=(row.model if row and row.model else settings.AI_MODEL),
        daily_limit=(row.daily_limit if row else settings.AI_DAILY_LIMIT),
    )


async def _ai_plans(db: AsyncSession) -> list[dict]:
    return [{"code": p.code, "name": p.name, "price_usd": float(p.price_usd)}
            for p in await db.scalars(select(Plan).where(Plan.active, Plan.ai_enabled).order_by(Plan.sort_order))]


async def _plan_allows_ai(db: AsyncSession, user: User) -> tuple[bool, Plan | None]:
    if user.role == "admin":
        return True, None
    plan = await _current_plan(db, user)
    return bool(plan and plan.ai_enabled), plan


async def require_ai(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    allowed, _ = await _plan_allows_ai(db, user)
    if not allowed:
        names = " o ".join(p["name"] for p in await _ai_plans(db)) or "un plan superior"
        raise HTTPException(status_code=403, detail=f"Diseñá con IA está incluido en {names}. Subí de nivel desde Mi Plan.")
    return user


async def _check_quota(user: User, limit: int):
    today = date.today().isoformat()
    key = f"ai:kitchen:{user.id}:{today}"
    n = await redis_client.incr(key)
    if n == 1:
        await redis_client.expire(key, 2 * 24 * 3600)
    if n > limit:
        raise HTTPException(status_code=429, detail=f"Llegaste al límite de {limit} diseños con IA por hoy. Mañana se renueva.")
    total = f"ai:total:{today}"
    await redis_client.incr(total)
    await redis_client.expire(total, 40 * 24 * 3600)


@router.get("/status")
async def ai_status(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """enabled = la IA está activada en el servidor; allowed = el plan del usuario la incluye."""
    cfg = await load_ai_config(db)
    allowed, plan = await _plan_allows_ai(db, user)
    return {"enabled": cfg.enabled, "allowed": allowed, "plan_name": plan.name if plan else None,
            "upgrade_plans": await _ai_plans(db)}


@router.get("/design-spec")
async def design_spec_schema():
    """Formato de la receta de ambiente (para pegar en otras IAs: ChatGPT, Gemini, Codex)."""
    return DESIGN_SPEC_SCHEMA


class DesignPrompt(BaseModel):
    prompt: str = Field(min_length=3, max_length=2000)
    type: str | None = None  # ambiente elegido en el formulario (la IA puede cambiarlo si el texto dice otro)
    room: dict[str, float] | None = None  # medidas ya cargadas en el formulario, si las hay


@router.post("/design")
async def design_from_text(body: DesignPrompt, user: User = Depends(require_ai), db: AsyncSession = Depends(get_db)):
    cfg = await load_ai_config(db)
    if not cfg.enabled:
        raise HTTPException(status_code=503, detail="El diseñador con IA no está activado en este momento.")
    await _check_quota(user, cfg.daily_limit)
    text = body.prompt.strip()
    if body.type:
        text += f"\n\nAmbiente elegido en el formulario: {body.type}"
    if body.room:
        text += f"\nMedidas del ambiente ya cargadas (mm): {body.room}"
    payload = {
        "model": cfg.model,
        "max_tokens": 1200,
        "system": SYSTEM_PROMPT,
        "tools": [{"name": "design_room", "description": "Arma el ambiente en el editor de Kubiox.", "input_schema": DESIGN_SPEC_SCHEMA}],
        "tool_choice": {"type": "tool", "name": "design_room"},
        "messages": [{"role": "user", "content": text}],
    }
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            res = await client.post("https://api.anthropic.com/v1/messages", json=payload, headers={
                "x-api-key": cfg.api_key, "anthropic-version": "2023-06-01", "content-type": "application/json",
            })
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="No se pudo hablar con la IA. Probá de nuevo en un rato.")
    if res.status_code != 200:
        log.warning("Anthropic %s: %s", res.status_code, res.text[:300])
        raise HTTPException(status_code=502, detail="La IA no pudo responder. Probá de nuevo en un rato.")
    blocks = res.json().get("content", [])
    spec = next((b.get("input") for b in blocks if b.get("type") == "tool_use"), None)
    if not isinstance(spec, dict):
        raise HTTPException(status_code=502, detail="La IA no devolvió un diseño. Probá describirlo con más detalle.")
    return {"spec": spec}


class DesignProject(BaseModel):
    name: str = Field(default="Ambiente", max_length=255)
    spec: dict[str, Any]
    client_id: str | None = None


@router.post("/projects/design", status_code=201)
async def project_from_spec(body: DesignProject, user: User = Depends(require_ai), db: AsyncSession = Depends(get_db)):
    """Crea un proyecto con la receta pendiente: el editor arma el ambiente al abrirlo."""
    if not isinstance(body.spec.get("room"), dict):
        raise HTTPException(status_code=422, detail="La receta necesita room con length y width (mm).")
    data = {
        "version": "1.0",
        "metadata": {"name": body.name, "units": "mm"},
        "environments": [],
        "standalone_modules": [],
        "pending_design_spec": body.spec,
    }
    client_uuid = None
    if body.client_id:
        try:
            client_uuid = uuid.UUID(body.client_id)
        except ValueError:
            raise HTTPException(status_code=422, detail="client_id inválido")
        data["metadata"]["client_id"] = str(client_uuid)
    project = Project(user_id=user.id, name=body.name, data=data, client_id=client_uuid)
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return {"id": str(project.id), "editor_path": f"/?project={project.id}"}
