const LONG_DATE = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "2027-01-02" → "sábado, 2 de enero de 2027". Un texto que no es una fecha se devuelve igual. */
export const longDateLabel = (value: string): string => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00.000Z`) : null;
  return date && !Number.isNaN(date.getTime()) ? LONG_DATE.format(date) : value;
};
