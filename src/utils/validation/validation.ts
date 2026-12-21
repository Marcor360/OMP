/** Valida que un string no esté vacío */
export const validateRequired = (
  value: string | null | undefined,
  fieldName = 'Este campo'
): string | undefined => {
  if (!value || value.trim().length === 0) {
    return `${fieldName} es requerido`;
  }
  return undefined;
};
/** Valida longitud mínima */
export const validateMinLength = (
  value: string | null | undefined,
  min: number,
  fieldName = 'Este campo'
): string | undefined => {
  if (!value || value.trim().length < min) {
    return `${fieldName} debe tener al menos ${min} caracteres`;
  }
  return undefined;
};
/** Verifica si hay algún error en un objeto de errores */
export const hasErrors = (errors: Record<string, string | undefined>): boolean =>
  Object.values(errors).some((e) => e !== undefined);
