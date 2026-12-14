"""Modelos 3D importados (SketchUp / 3D Warehouse / .obj / .glb) para usar como
decoración en los proyectos. La app los convierte a .glb antes de subirlos; acá
solo se guardan en MinIO (pueden llegar comprimidos con gzip; se guardan
descomprimidos) bajo la cuenta dueña (la del equipo, si es miembro) y
se devuelven a quien pertenezca a esa cuenta."""

import re
import uuid
import zlib

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import Response

from app.core.dependencies import get_current_user
from app.models.user import User
from app.services import storage

router = APIRouter(prefix="/api/v1/assets", tags=["assets"])

MAX_MODEL_BYTES = 25 * 1024 * 1024       # lo que se sube
MAX_GLB_BYTES = 80 * 1024 * 1024         # el .glb ya descomprimido
_TOO_BIG = "El modelo es demasiado pesado (más de {} MB). Probá exportarlo sin texturas o simplificado."
_ID = re.compile(r"^[0-9a-f-]{36}$")


def _owner(user: User) -> str:
    return str(user.team_owner_id or user.id)


@router.post("/models", status_code=201)
async def upload_model(file: UploadFile, user: User = Depends(get_current_user)):
    data = bytearray()
    while chunk := await file.read(1024 * 1024):
        data.extend(chunk)
        if len(data) > MAX_MODEL_BYTES:
            raise HTTPException(status_code=422, detail=_TOO_BIG.format(25))
    if bytes(data[:2]) == b"\x1f\x8b":
        data = _gunzip(bytes(data))
    if bytes(data[:4]) != b"glTF":
        raise HTTPException(status_code=422, detail="Archivo de modelo inválido")
    asset_id = str(uuid.uuid4())
    storage.upload_model(_owner(user), asset_id, bytes(data))
    return {"asset_id": asset_id, "size": len(data)}


def _gunzip(raw: bytes) -> bytes:
    d = zlib.decompressobj(16 + zlib.MAX_WBITS)
    try:
        out = d.decompress(raw, MAX_GLB_BYTES + 1)
    except zlib.error:
        raise HTTPException(status_code=422, detail="Archivo de modelo inválido")
    if len(out) > MAX_GLB_BYTES or d.unconsumed_tail:
        raise HTTPException(status_code=422, detail=_TOO_BIG.format(MAX_GLB_BYTES // (1024 * 1024)))
    return out


@router.get("/models/{asset_id}")
async def get_model(asset_id: str, user: User = Depends(get_current_user)):
    if not _ID.match(asset_id):
        raise HTTPException(status_code=404, detail="Modelo no encontrado")
    result = storage.get_object(f"models/{_owner(user)}/{asset_id}.glb")
    if result is None:
        raise HTTPException(status_code=404, detail="Modelo no encontrado")
    data, _ = result
    return Response(content=data, media_type="model/gltf-binary",
                    headers={"Cache-Control": "private, max-age=31536000, immutable"})
