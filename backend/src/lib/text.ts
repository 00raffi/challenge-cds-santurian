/**
 * Normaliza texto para búsqueda parcial insensible a mayúsculas y tildes.
 * Ejemplo: "Café Térmico" -> "cafe termico"
 */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
