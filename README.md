# Kubiox

**🌐 [kubiox.com](https://kubiox.com)** · App: [app.kubiox.com](https://app.kubiox.com)

Software de diseño de muebles a medida en 3D para carpinterías: presupuesto en menos de 1 hora, lista y plano de corte, cantos y archivos para CNC, seccionadora y canteadora. Partner oficial en Paraguay: MAVEQ S.A.

Kubiox es una aplicación web progresiva (PWA) para el **diseño paramétrico de muebles** de melamina, madera y derivados. Permite diseñar muebles desde piezas sueltas o templates inteligentes, visualizarlos en 3D, manipular dimensiones con gestos táctiles tipo SketchUp, explotar el mueble para inspeccionar cada pieza y generar automáticamente la lista de materiales, el despiece optimizado por tablero y los planos de corte en 2D con cotas.

Corre 100% en el navegador (sin instalaciones ni plugins), es ultra-liviana para tablets y PCs de gama media, y funciona offline como una app nativa.

**Modelo:** producto pago oficial de Kubiox, desarrollado por QUANTEX. Stack técnico sin costos de infraestructura en desarrollo (todo corre local con Docker), sin Node.js en el backend, sin servicios cloud pagos obligatorios.

## Contenido

- [Arquitectura](#arquitectura)
- [Stack tecnológico](#stack-tecnológico)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Puesta en marcha](#puesta-en-marcha)
- [Servicios y puertos](#servicios-y-puertos)
- [Variables de entorno](#variables-de-entorno)
- [Testing](#testing)

## Arquitectura

El sistema se compone de una API REST en Python, dos frontends Vue 3 (la PWA de diseño y un dashboard de administración/cuenta) y un proxy Nginx que unifica el acceso. Todo se orquesta con Docker Compose para desarrollo local.

```
                         ┌───────────────┐
                         │     Nginx     │  :17080
                         │ (reverse proxy)│
                         └───────┬───────┘
                    ┌────────────┼────────────┐
                    │            │             │
             ┌──────▼─────┐ ┌────▼─────┐ ┌─────▼──────┐
             │  Dashboard  │ │  Backend │ │    PWA     │
             │   (Vue 3)   │ │ (FastAPI)│ │  (Vue 3)   │
             │   :17301    │ │  :17800  │ │   :17300   │
             └─────────────┘ └────┬─────┘ └────────────┘
                                   │
                 ┌─────────────────┼──────────────────┐
                 │                 │                  │
          ┌──────▼─────┐   ┌───────▼──────┐   ┌───────▼──────┐
          │ PostgreSQL │   │    Redis     │   │    MinIO     │
          │   :17432   │   │    :17379    │   │ :17900/17901 │
          └────────────┘   └──────────────┘   └──────────────┘
```

- **PWA (kubapp)**: diseñador 3D de muebles, funciona offline con IndexedDB (Dexie), exporta PDF/Excel y planos 2D en el cliente.
- **Dashboard**: landing pública, cuenta de usuario y panel de administración.
- **Backend**: API REST asíncrona, autenticación JWT, catálogo de materiales/herrajes, proyectos, clientes, equipos, CRM, suscripciones y pagos (Bancard, transferencia o efectivo).
- **PostgreSQL**: persistencia principal (JSONB para proyectos).
- **Redis**: cache y broker de tareas en background.
- **MinIO**: almacenamiento S3-compatible local para thumbnails y exports.

## Stack tecnológico

### Backend — API REST Python

| Componente | Tecnología |
|---|---|
| Framework | FastAPI |
| Servidor ASGI | Uvicorn |
| ORM | SQLAlchemy 2.0 (async) |
| Driver DB | asyncpg |
| Validación | Pydantic v2 |
| Auth | PyJWT + Passlib/bcrypt |
| Pagos | Bancard (online), transferencia y efectivo |
| Cache | Redis |
| Tests | pytest + pytest-asyncio |

### Frontend — PWA (diseñador 3D)

| Componente | Tecnología |
|---|---|
| Framework | Vue 3 (Composition API) |
| Build tool | Vite + vite-plugin-pwa |
| Motor 3D | Three.js |
| Animaciones | GSAP |
| Estado | Pinia |
| DB local / offline | Dexie.js (IndexedDB) |
| Exportación | jsPDF + autoTable, SheetJS (xlsx) |
| Tests | Vitest |

### Frontend — Dashboard (cuenta + admin)

| Componente | Tecnología |
|---|---|
| Framework | Vue 3 (Composition API) |
| Build tool | Vite |
| Estilos | Tailwind CSS |
| Gráficos | Chart.js |
| HTTP client | Axios |

### Infraestructura

| Componente | Tecnología |
|---|---|
| Base de datos | PostgreSQL 16 |
| Cache / broker | Redis 7 |
| Storage de objetos | MinIO |
| Proxy reverso | Nginx |
| Orquestación local | Docker Compose |

## Estructura del repositorio

```
kubapp/
├── backend/          # API FastAPI (routers, modelos, schemas, servicios, tests)
├── pwa/              # PWA Vue 3 — diseñador 3D de muebles
├── dashboard/         # Dashboard Vue 3 — landing, cuenta y admin
├── database/          # init.sql, migrations/ y seeds/ de PostgreSQL
├── nginx/             # Configuración del proxy reverso
├── deploy/             # Scripts de despliegue al VPS
└── docker-compose.yml  # Orquestación local de todos los servicios
```

## Puesta en marcha

### Requisitos

- Docker y Docker Compose
- (Opcional) `git` para clonar el repositorio

### Pasos

```bash
git clone https://github.com/ivancheaib1/kubiox.git
cd kubiox
cp .env.example .env
docker compose up --build
```

Al levantar el stack quedan disponibles:

- **App (Nginx)**: http://localhost:17080
- **API docs (Swagger)**: http://localhost:17080/docs
- **PWA (directo)**: http://localhost:17300
- **Dashboard (directo)**: http://localhost:17301
- **Backend (directo)**: http://localhost:17800
- **MinIO console**: http://localhost:17901

## Servicios y puertos

Kubapp usa un rango de puertos no estándar (17xxx) para evitar colisiones con otros proyectos locales.

| Servicio | Puerto host | Descripción |
|---|---|---|
| Nginx | 17080 | Punto de entrada único (proxy a dashboard, PWA y API) |
| PWA | 17300 | Vite dev server del diseñador 3D |
| Dashboard | 17301 | Vite dev server de cuenta/admin |
| Backend | 17800 | API FastAPI (Uvicorn con `--reload`) |
| PostgreSQL | 17432 | Base de datos |
| Redis | 17379 | Cache / broker |
| MinIO API | 17900 | Storage S3-compatible |
| MinIO Console | 17901 | UI de administración de MinIO |

## Variables de entorno

Copiar `.env.example` a `.env` en la raíz del proyecto:

```bash
# Stripe es opcional en desarrollo
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

El resto de la configuración (credenciales de Postgres, Redis, MinIO, `JWT_SECRET`) está definida como valores de desarrollo directamente en `docker-compose.yml`. **Para un despliegue real, esos valores deben moverse a variables de entorno y rotarse.**

## Testing

```bash
# Backend
docker compose exec backend pytest

# PWA
docker compose exec pwa npm run test
```

## Estado del proyecto

En desarrollo activo. Sitio: [kubiox.com](https://kubiox.com).
