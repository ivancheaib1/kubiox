import Dexie from 'dexie'

// DB local (spec §2.3): proyectos offline + cola de sincronización
export const db = new Dexie('kubapp')

db.version(1).stores({
  projects: 'id, updated_at',
  queue: '++id, created_at'
})

// v2: módulos personalizados (spec §8.2) + cache clave-valor de catálogos
db.version(2).stores({
  projects: 'id, updated_at',
  queue: '++id, created_at',
  modules: 'id',
  kv: 'key'
})
