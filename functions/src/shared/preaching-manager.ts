/** PURO: lo comparten la app y las Functions; no importar firebase ni react-native. */
interface ServiceDuty { position?: string; department?: string; label?: string }

interface PreachingProfile {
  privileges?: { isElder?: boolean };
  servicePosition?: string;
  serviceDepartment?: string;
  serviceAssignments?: readonly ServiceDuty[];
}

const isInChargeOfPreaching = ({ position, department }: ServiceDuty): boolean =>
  position === 'encargado' && (department === 'predicacion' || department === 'territorios');

/** Anciano encargado de predicación o territorios. Espejo en rules_src/03-roles-and-managers.rules. */
export const isPreachingManager = (profile: PreachingProfile | null | undefined): boolean =>
  profile?.privileges?.isElder === true && (
    isInChargeOfPreaching({ position: profile.servicePosition, department: profile.serviceDepartment })
    || profile.serviceAssignments?.some(isInChargeOfPreaching) === true
  );
