// Exportación del árbol completo del proyecto (spec §13.3)
export function exportProjectJSON(project) {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${(project.metadata?.name || 'proyecto').replace(/\s+/g, '_')}.kubiox.json`
  a.click()
  URL.revokeObjectURL(url)
}
