/**
 * Utilidades para la regla operativa de ventana de 2 meses
 *
 * Toda la operación visible de la app debe limitarse a una ventana máxima de 2 meses:
 * - ventana operativa = desde hoy hasta hoy + 2 meses
 * - datos vencidos = historial o archivado
 * - datos demasiado futuros = fuera de la vista operativa principal
 */

/**
 * Obtiene la ventana operativa actual
 * @returns Objeto con fecha de inicio (hoy) y fecha de fin (hoy + 2 meses)
 */
export function getOperationalWindow(): { start: Date; end: Date } {
  const now = new Date();

  // Inicio: hoy al inicio del día
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  // Fin: hoy + 2 meses, al final del día
  const end = new Date(now);
  end.setMonth(end.getMonth() + 2);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

/**
 * Verifica si una fecha ya venció (es anterior al inicio de la ventana operativa)
 * @param date - Fecha a verificar
 * @returns true si la fecha ya venció
 */
export function isExpired(date: Date | null | undefined): boolean {
  if (!date) return false;

  const { start } = getOperationalWindow();
  return new Date(date) < start;
}

/**
 * Estado operacional de una fecha
 */
export type OperationalStatus = 'expired' | 'current' | 'upcoming' | 'beyond';

/**
 * Obtiene los limites de la ventana operativa en formato YYYY-MM-DD.
 */
export function getOperationalDateBounds(): { minDate: string; maxDate: string } {
  const { start, end } = getOperationalWindow();
  const formatDate = (date: Date): string =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`;

  return { minDate: formatDate(start), maxDate: formatDate(end) };
}
