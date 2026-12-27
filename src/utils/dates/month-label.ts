/** "diciembre de 2026" a partir de un mes `YYYY-MM`. */
export const formatMonthLabel = (monthId: string, locale: string): string => {
  const [year, month] = monthId.split('-').map(Number);
  if (!year || !month) return monthId;

  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1)
  );
};
