import { useMemo } from 'react';

import { useDepartmentAssignments } from '@/src/modules/organization/hooks/useDepartmentAssignments';
import { buildOrganizationOverview } from '@/src/modules/organization/utils/organizationOverview';

export const useOrganizationChart = (congregationId: string | null) => {
  const data = useDepartmentAssignments(congregationId);
  const { departments, assignments } = data;
  const overview = useMemo(() => buildOrganizationOverview(departments, assignments), [assignments, departments]);

  return { ...data, overview };
};
