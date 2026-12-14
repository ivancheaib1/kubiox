import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_user, require_active_plan
from app.models.project import Project
from app.services.plan_service import check_project_slot
from app.models.user import User
from app.schemas.project import ProjectOut

router = APIRouter(prefix="/api/v1/sync", tags=["sync"], dependencies=[Depends(require_active_plan)])


class SyncChange(BaseModel):
    project_id: uuid.UUID | None = None
    action: str  # 'create' | 'update' | 'delete'
    name: str | None = None
    data: dict[str, Any] | None = None
    updated_at: datetime | None = None


class SyncRequest(BaseModel):
    changes: list[SyncChange]


@router.post("/")
async def push_changes(body: SyncRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Sincronización last-write-wins básica. Resolución de conflictos avanzada: fase 5."""
    applied, skipped = 0, 0
    for change in body.changes:
        if change.action == "create" and change.name and change.data is not None:
            try:
                await check_project_slot(db, user, None)
            except HTTPException:
                skipped += 1  # plan con proyectos por cliente: se crea desde la app eligiendo el cliente
                continue
            db.add(Project(user_id=user.id, name=change.name, data=change.data))
            applied += 1
        elif change.action == "update" and change.project_id:
            project = await db.get(Project, change.project_id)
            if project and project.user_id == user.id:
                if change.name:
                    project.name = change.name
                if change.data is not None:
                    project.data = change.data
                applied += 1
            else:
                skipped += 1
        elif change.action == "delete" and change.project_id:
            project = await db.get(Project, change.project_id)
            if project and project.user_id == user.id:
                await db.delete(project)
                applied += 1
            else:
                skipped += 1
        else:
            skipped += 1
    await db.commit()
    return {"applied": applied, "skipped": skipped}


@router.get("/changes")
async def get_changes(since: datetime, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.scalars(
        select(Project).where(Project.user_id == user.id, Project.updated_at > since)
    )
    return [{"id": p.id, "name": p.name, "updated_at": p.updated_at} for p in result]


@router.get("/download", response_model=list[ProjectOut])
async def download_all(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(Project).where(Project.user_id == user.id))
    return list(result)
