import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_user, require_active_plan
from app.core.exceptions import NotFoundError
from app.models.project import Project
from app.models.user import User
from app.schemas.project import ProjectCreate, ProjectUpdate, ProjectOut, ProjectListItem
from app.services.plan_service import check_project_slot

router = APIRouter(prefix="/api/v1/projects", tags=["projects"], dependencies=[Depends(require_active_plan)])


async def _get_owned(project_id: uuid.UUID, user: User, db: AsyncSession, allow_admin: bool = False) -> Project:
    project = await db.get(Project, project_id)
    if project is None or (project.user_id != user.id and not (allow_admin and user.role == "admin")):
        raise NotFoundError("Proyecto")
    return project


@router.get("/", response_model=list[ProjectListItem])
async def list_projects(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.scalars(
        select(Project).where(Project.user_id == user.id).order_by(Project.updated_at.desc())
    )
    return list(result)


@router.post("/", response_model=ProjectOut, status_code=201)
async def create_project(body: ProjectCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if not body.is_template:
        await check_project_slot(db, user, body.client_id)
    project = Project(user_id=user.id, **body.model_dump())
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return project


@router.get("/{project_id}", response_model=ProjectOut)
async def get_project(project_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await _get_owned(project_id, user, db, allow_admin=True)


@router.put("/{project_id}", response_model=ProjectOut)
async def update_project(
    project_id: uuid.UUID, body: ProjectUpdate,
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    project = await _get_owned(project_id, user, db, allow_admin=True)
    fields = body.model_dump(exclude_unset=True)
    if "client_id" in fields and fields["client_id"] != project.client_id and not project.is_template:
        await check_project_slot(db, user, fields["client_id"], exclude_project_id=project.id)
    for field, value in fields.items():
        setattr(project, field, value)
    project.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.commit()
    await db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=204)
async def delete_project(project_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    project = await _get_owned(project_id, user, db, allow_admin=True)
    await db.delete(project)
    await db.commit()


@router.post("/{project_id}/duplicate", response_model=ProjectOut, status_code=201)
async def duplicate_project(project_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    original = await _get_owned(project_id, user, db, allow_admin=True)
    if not original.is_template:
        await check_project_slot(db, user, original.client_id)
    copy = Project(
        user_id=original.user_id,
        client_id=original.client_id,
        name=f"{original.name} (copia)",
        data=original.data,
        is_template=original.is_template,
        template_category=original.template_category,
    )
    db.add(copy)
    await db.commit()
    await db.refresh(copy)
    return copy
