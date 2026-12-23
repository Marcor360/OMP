/** "jueves, 24 de diciembre" → "Jueves, 24 de diciembre". `textTransform` pondría mayúscula en cada palabra. */
export const capitalizeFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
