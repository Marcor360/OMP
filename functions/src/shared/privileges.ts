/**
 * Privilegios de servicio, NO roles del sistema (admin/supervisor/usuario).
 * PURO: lo comparten la app y las Functions.
 */
export interface AppointedFlags { isElder?: unknown; isMinisterialServant?: unknown }

/** Anciano o siervo ministerial, segun el perfil o su mapa `privileges`. */
export const isElderOrServant = (profile: AppointedFlags & { privileges?: unknown }): boolean => {
  const nested = (profile.privileges ?? {}) as AppointedFlags;
  return [profile.isElder, profile.isMinisterialServant, nested.isElder, nested.isMinisterialServant].includes(true);
};
