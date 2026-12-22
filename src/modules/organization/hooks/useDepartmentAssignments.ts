import { useCallback, useEffect, useState } from 'react';

import {
  type Department,
  type DepartmentAssignment,
} from '@/src/modules/organization/types/organization.types';
import {
  getDepartmentAssignments,
  getDepartments,
} from '@/src/modules/organization/services/organizationService';
import { formatFirestoreError, isPermissionDeniedError } from '@/src/utils/errors/errors';
import { getErrorText } from '@/src/utils/errors/error-text';

export const useDepartmentAssignments = (congregationId: string | null) => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [assignments, setAssignments] = useState<DepartmentAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!congregationId) {
      setDepartments([]);
      setAssignments([]);
      setLoading(false);
      setError(getErrorText('SES-004'));
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const [loadedDepartments, loadedAssignments] = await Promise.all([
        getDepartments(congregationId),
        getDepartmentAssignments(congregationId),
      ]);
      setDepartments(loadedDepartments);
      setAssignments(loadedAssignments);
    } catch (requestError) {
      setError(isPermissionDeniedError(requestError) ? getErrorText('ORG-001') : formatFirestoreError(requestError));
      setDepartments([]);
      setAssignments([]);
    } finally {
      setLoading(false);
    }
  }, [congregationId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    departments,
    assignments,
    loading,
    error,
    refresh,
  };
};
