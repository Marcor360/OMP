import type { MeetingPart } from '@/functions/src/shared/meeting-parts';
import type { MonthlyLimits } from '@/functions/src/shared/monthly-limits';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useToast } from '@/src/context/toast-context';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n/index';
import {
  createUserByAdmin,
  updateUserByAdmin,
  updateUserPasswordByAdmin,
} from '@/src/services/users/admin-users-service';
import { getUserById } from '@/src/services/users/users-service';
import type {
  PermissionAction,
  PermissionDepartment,
  TerritoryPermissionAction,
  UserGender,
  UserPermissions,
  UserPrivileges,
  UserResponsibilities,
  UserRole,
  UserServiceAssignment,
  UserServiceDepartment,
  UserServicePosition,
} from '@/src/types/user';
import { copyToClipboard } from '@/src/utils/clipboard/clipboard';
import { AppError, formatFirestoreError } from '@/src/utils/errors/errors';
import { showAlert } from '@/src/utils/ui/alerts';
import {
  assignmentKey,
  buildDepartmentLabel,
  buildGeneratedEmailPreview,
  ensureAdminElderPrivileges,
  needsDepartment,
  normalizeServiceAssignmentForPayload,
  requiresAdminElderAssignment,
  resolveServiceAssignmentFromUser,
  toCreatePayload,
  toFormValues,
  toUpdatePayload,
} from '@/src/screens/users/user-form/user-form.mapper';
import {
  canEditUserForm,
  getAllowedPermissionLabels,
  getUserFormEffectivePermissions,
} from '@/src/screens/users/user-form/user-form.permissions';
import type {
  ServiceSelection,
  UserFormController,
  UserFormErrors,
  UserFormMode,
} from '@/src/screens/users/user-form/user-form.types';
import {
  hasUserFormErrors,
  validateUserForm,
} from '@/src/screens/users/user-form/user-form.validators';
import { useUserFormDirectoryData } from '@/src/screens/users/user-form/use-user-form-directory-data';
import { getErrorText } from '@/src/utils/errors/error-text';

export const useUserForm = (): UserFormController => {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const mode: UserFormMode = id ? 'edit' : 'create';
  const { showToast } = useToast();
  const { t } = useI18n();
  const { appUser, congregationId, isAdmin, loadingProfile, profileError } = useUser();
  const canEdit = canEditUserForm(appUser, mode);

  const [displayName, setDisplayName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [secondLastName, setSecondLastName] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('user');
  const [gender, setGender] = useState<UserGender | null>(null);
  const [phone, setPhone] = useState('');
  const [servicePositionDraft, setServicePositionDraft] = useState<ServiceSelection>('none');
  const [serviceDepartmentDraft, setServiceDepartmentDraft] = useState<UserServiceDepartment | ''>('');
  const [serviceAssignments, setServiceAssignments] = useState<UserServiceAssignment[]>([]);
  const [participationChanged, setParticipationChanged] = useState(false);
  const [participation, setParticipation] = useState<import('@/functions/src/shared/participation').Participation>();
  const [meetingParts, setMeetingParts] = useState<MeetingPart[]>([]);
  const [meetingPartsChanged, setMeetingPartsChanged] = useState(false);
  const [monthlyLimits, setMonthlyLimits] = useState<MonthlyLimits>({});
  const [monthlyLimitsChanged, setMonthlyLimitsChanged] = useState(false);
  const [privileges, setPrivileges] = useState<UserPrivileges>({});
  const [responsibilities, setResponsibilities] = useState<UserResponsibilities>({});
  const [permissions, setPermissions] = useState<UserPermissions>({});
  const [errors, setErrors] = useState<UserFormErrors>({});
  const [loading, setLoading] = useState(mode === 'edit');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const { activeUsers, allowedEmailDomain, planUsage } = useUserFormDirectoryData(congregationId, isAdmin);

  useEffect(() => {
    if (mode !== 'edit') {
      setLoading(false);
      return;
    }

    if (!id || loadingProfile || !congregationId) return;

    getUserById(id)
      .then((loadedUser) => {
        if (!loadedUser) {
          showAlert(t('common.error'), getErrorText('USR-001'));
          router.back();
          return;
        }

        if (loadedUser.congregationId !== congregationId) {
          showAlert(t('common.error'), getErrorText('PER-003'));
          router.back();
          return;
        }

        if (loadedUser.role === 'admin' && !isAdmin) {
          showAlert(t('users.error.actionNotAllowed'), t('users.error.cannotManageAdmin'));
          router.back();
          return;
        }

        const formValues = toFormValues(loadedUser);
        setDisplayName(formValues.displayName);
        setRole(formValues.role);
        setGender(formValues.gender);
        setPhone(formValues.phone);
        setServiceAssignments(formValues.serviceAssignments);
        setParticipationChanged(false);
        setParticipation(loadedUser.participation);
        setMeetingParts(loadedUser.meetingParts ?? []);
        setMeetingPartsChanged(false);
        setMonthlyLimits(loadedUser.monthlyLimits ?? {});
        setMonthlyLimitsChanged(false);
        setPrivileges(formValues.privileges);
        setResponsibilities(formValues.responsibilities);
        setPermissions(formValues.permissions);
      })
      .catch((requestError) => {
        showAlert(t('common.error'), formatFirestoreError(requestError));
        router.back();
      })
      .finally(() => setLoading(false));
  }, [congregationId, id, isAdmin, loadingProfile, mode, router, t]);

  const generatedEmailPreview = useMemo(
    () => buildGeneratedEmailPreview(firstName, middleName, lastName, allowedEmailDomain),
    [allowedEmailDomain, firstName, middleName, lastName]
  );

  const handleCopyValue = async (label: string, value: string) => {
    if (!value.trim()) {
      showAlert(t('users.form.copy.emptyTitle'), t('users.form.copy.emptyMessage', { label }));
      return;
    }

    try {
      await copyToClipboard(value);
      showAlert(t('users.form.copy.doneTitle'), t('users.form.copy.doneMessage', { label }));
    } catch {
      showAlert(t('users.form.copy.failedTitle'), t('users.form.copy.failedMessage'));
    }
  };

  const positionOptions = useMemo<ServiceSelection[]>(
    () =>
      role === 'admin'
        ? ['none', 'coordinador', 'secretario', 'encargado', 'auxiliar']
        : ['none', 'encargado', 'auxiliar'],
    [role]
  );

  const occupiedAssignments = useMemo(() => {
    const occupiedUniquePositions = new Set<UserServicePosition>();
    const occupiedManagerDepartments = new Set<UserServiceDepartment>();

    activeUsers.forEach((user) => {
      if (id && user.uid === id) return;

      resolveServiceAssignmentFromUser(user).forEach((assignment) => {
        if (
          assignment.position === 'coordinador' ||
          assignment.position === 'secretario'
        ) {
          occupiedUniquePositions.add(assignment.position);
        }

        if (assignment.position === 'encargado' && assignment.department) {
          occupiedManagerDepartments.add(assignment.department);
        }
      });
    });

    return {
      occupiedUniquePositions,
      occupiedManagerDepartments,
    };
  }, [activeUsers, id]);

  const isPositionOccupied = (position: ServiceSelection): boolean => {
    if (position === 'none' || position === 'auxiliar') return false;

    if (position === 'coordinador' || position === 'secretario') {
      return occupiedAssignments.occupiedUniquePositions.has(position);
    }

    return false;
  };

  const isDepartmentOccupied = (department: UserServiceDepartment): boolean => {
    if (servicePositionDraft === 'none') return false;

    const alreadyAssignedToCurrentUser = serviceAssignments.some(
      (assignment) =>
        assignment.position === servicePositionDraft &&
        assignment.department === department
    );

    if (alreadyAssignedToCurrentUser) return true;

    return (
      servicePositionDraft === 'encargado' &&
      occupiedAssignments.occupiedManagerDepartments.has(department)
    );
  };

  const isDraftAssignmentUnavailable = (assignment: UserServiceAssignment | null): boolean => {
    if (!assignment) return true;
    if (serviceAssignments.some((item) => assignmentKey(item) === assignmentKey(assignment))) return true;
    if (isPositionOccupied(assignment.position)) return true;
    return (
      assignment.position === 'encargado' &&
      Boolean(assignment.department) &&
      occupiedAssignments.occupiedManagerDepartments.has(assignment.department as UserServiceDepartment)
    );
  };

  const hasUniqueServicePosition = (position: 'coordinador' | 'secretario'): boolean =>
    serviceAssignments.some((assignment) => assignment.position === position);

  const selectedDraftAssignment = useMemo<UserServiceAssignment | null>(() => {
    if (servicePositionDraft === 'none') return null;
    const department = needsDepartment(servicePositionDraft) ? serviceDepartmentDraft : '';
    const label = buildDepartmentLabel(servicePositionDraft, department);
    return label
      ? {
          position: servicePositionDraft,
          department: department || undefined,
          label,
        }
      : null;
  }, [serviceDepartmentDraft, servicePositionDraft]);

  const assignmentsRequiringAdminElder = useMemo(
    () =>
      selectedDraftAssignment
        ? [...serviceAssignments, selectedDraftAssignment]
        : serviceAssignments,
    [selectedDraftAssignment, serviceAssignments]
  );
  const requiresAdminElder = requiresAdminElderAssignment(assignmentsRequiringAdminElder);

  const addServiceAssignment = () => {
    if (!isAdmin || !selectedDraftAssignment) return;
    if (serviceAssignments.some((item) => assignmentKey(item) === assignmentKey(selectedDraftAssignment))) {
      setErrors((current) => ({ ...current, assignment: t('users.form.error.positionAdded') }));
      return;
    }
    if (isPositionOccupied(selectedDraftAssignment.position)) {
      setErrors((current) => ({ ...current, assignment: t('users.form.error.positionTaken') }));
      return;
    }
    if (
      selectedDraftAssignment.position === 'encargado' &&
      selectedDraftAssignment.department &&
      occupiedAssignments.occupiedManagerDepartments.has(selectedDraftAssignment.department)
    ) {
      const department = selectedDraftAssignment.department;
      setErrors((current) => ({
        ...current,
        assignment: t('users.form.error.managerTaken', { department: t(`serviceDepartment.${department}`) }),
      }));
      return;
    }
    if (
      (
        selectedDraftAssignment.position === 'coordinador' &&
        hasUniqueServicePosition('secretario')
      ) ||
      (
        selectedDraftAssignment.position === 'secretario' &&
        hasUniqueServicePosition('coordinador')
      )
    ) {
      setErrors((current) => ({
        ...current,
        assignment: t('users.form.error.coordinatorSecretary'),
      }));
      return;
    }
    setServiceAssignments((current) => [...current, selectedDraftAssignment]);
    if (requiresAdminElderAssignment([selectedDraftAssignment])) {
      setRole('admin');
      setPrivileges((current) => ({
        ...current,
        isElder: true,
        isMinisterialServant: false,
      }));
    }
    setServicePositionDraft('none');
    setServiceDepartmentDraft('');
    setErrors((current) => ({ ...current, assignment: undefined }));
  };

  const removeServiceAssignment = (target: UserServiceAssignment) => {
    if (!isAdmin) return;
    setServiceAssignments((current) =>
      current.filter((item) => assignmentKey(item) !== assignmentKey(target))
    );
  };

  const togglePrivilege = (key: keyof UserPrivileges) => {
    if (!isAdmin) return;

    setPrivileges((current) => {
      const nextValue = !current[key];
      const next: UserPrivileges = {
        ...current,
        [key]: nextValue,
      };

      if (key === 'isElder' && nextValue) {
        next.isMinisterialServant = false;
      }
      if (key === 'isMinisterialServant' && nextValue) {
        next.isElder = false;
      }
      if (key === 'isRegularPioneer' && nextValue) {
        next.isAuxiliaryPioneer = false;
      }
      if (key === 'isAuxiliaryPioneer' && nextValue) {
        next.isRegularPioneer = false;
      }

      return next;
    });
  };

  const togglePermission = (department: PermissionDepartment, action: PermissionAction) => {
    if (!isAdmin || role !== 'supervisor') return;

    setPermissions((current) => ({
      ...current,
      [department]: {
        ...(current[department] ?? {}),
        [action]: !(current[department]?.[action] === true),
      },
    }));
  };

  const toggleTerritoryPermission = (action: TerritoryPermissionAction) => {
    if (!isAdmin || role !== 'supervisor') return;

    setPermissions((current) => ({
      ...current,
      predicacion: {
        ...(current.predicacion ?? {}),
        territories: {
          ...(current.predicacion?.territories ?? {}),
          [action]: !(current.predicacion?.territories?.[action] === true),
        },
      },
    }));
  };

  const effectivePermissions = useMemo(
    () => getUserFormEffectivePermissions({ role, permissions, serviceAssignments }),
    [permissions, role, serviceAssignments]
  );

  const allowedPermissionLabels = useMemo(
    () => getAllowedPermissionLabels(effectivePermissions, t),
    [effectivePermissions, t]
  );

  const updateRole = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole !== 'admin' && (servicePositionDraft === 'coordinador' || servicePositionDraft === 'secretario')) {
      setServicePositionDraft('none');
      setServiceDepartmentDraft('');
    }
  };

  const updateServicePositionDraft = (nextPosition: ServiceSelection) => {
    const unavailable =
      !positionOptions.includes(nextPosition)
      || ((nextPosition === 'coordinador' || nextPosition === 'secretario')
        && occupiedAssignments.occupiedUniquePositions.has(nextPosition));
    const normalizedPosition = unavailable ? 'none' : nextPosition;

    setServicePositionDraft(normalizedPosition);
    if (!needsDepartment(normalizedPosition)) {
      setServiceDepartmentDraft('');
      return;
    }

    if (
      normalizedPosition === 'encargado'
      && serviceDepartmentDraft
      && occupiedAssignments.occupiedManagerDepartments.has(serviceDepartmentDraft)
    ) {
      setServiceDepartmentDraft('');
    }
  };

  const updateServiceDepartmentDraft = (nextDepartment: UserServiceDepartment | '') => {
    const unavailable =
      servicePositionDraft === 'none'
      || !needsDepartment(servicePositionDraft)
      || (servicePositionDraft === 'encargado'
        && nextDepartment !== ''
        && occupiedAssignments.occupiedManagerDepartments.has(nextDepartment));
    setServiceDepartmentDraft(unavailable ? '' : nextDepartment);
  };

  const validate = (): boolean => {
    const nextErrors = validateUserForm({
      mode,
      displayName,
      firstName,
      lastName,
      password,
      newPassword,
      hasGender: Boolean(gender),
      privileges,
    }, t);

    setErrors(nextErrors);
    return !hasUserFormErrors(nextErrors);
  };

  const resetSaving = (): void => {
    savingRef.current = false;
    setSaving(false);
  };

  const handleSave = async () => {
    if (savingRef.current) return;

    if (!canEdit) {
      showAlert(t('common.error'), getErrorText('PER-003'));
      return;
    }

    if (!congregationId) {
      showAlert(t('common.error'), profileError ?? getErrorText('SES-004'));
      return;
    }

    if (!validate()) return;

    savingRef.current = true;
    setSaving(true);

    try {
      const selectedGender = gender;
      if (!selectedGender) {
        setErrors((current) => ({ ...current, gender: t('users.form.error.gender') }));
        resetSaving();
        return;
      }

      let finalServiceAssignments = serviceAssignments.map(normalizeServiceAssignmentForPayload);

      if (
        selectedDraftAssignment &&
        !finalServiceAssignments.some((item) => assignmentKey(item) === assignmentKey(selectedDraftAssignment))
      ) {
        if (isPositionOccupied(selectedDraftAssignment.position)) {
          setErrors((current) => ({ ...current, assignment: t('users.form.error.positionTaken') }));
          resetSaving();
          return;
        }

        if (
          selectedDraftAssignment.position === 'encargado' &&
          selectedDraftAssignment.department &&
          occupiedAssignments.occupiedManagerDepartments.has(selectedDraftAssignment.department)
        ) {
          const department = selectedDraftAssignment.department;
          setErrors((current) => ({
            ...current,
            assignment: t('users.form.error.managerTaken', { department: t(`serviceDepartment.${department}`) }),
          }));
          resetSaving();
          return;
        }

        finalServiceAssignments = [
          ...finalServiceAssignments,
          normalizeServiceAssignmentForPayload(selectedDraftAssignment),
        ];
      }

      const finalRole: UserRole = requiresAdminElderAssignment(finalServiceAssignments) ? 'admin' : role;
      const finalPrivileges = ensureAdminElderPrivileges(finalServiceAssignments, privileges);

      if (mode === 'create') {
        const createdUser = await createUserByAdmin(
          toCreatePayload({
            mode,
            isAdmin,
            displayName,
            firstName,
            middleName,
            lastName,
            secondLastName,
            password,
            email: generatedEmailPreview,
            role: finalRole,
            congregationId,
            gender: selectedGender,
            phone,
            serviceAssignments: finalServiceAssignments,
            privileges: finalPrivileges,
            participation,
            meetingParts: meetingPartsChanged ? meetingParts : undefined,
            monthlyLimits: monthlyLimitsChanged ? monthlyLimits : undefined,
            responsibilities,
            permissions,
          })
        );
        const verifiedUser = await getUserById(createdUser.uid, { forceServer: true });

        if (!verifiedUser || verifiedUser.congregationId !== congregationId) {
          throw new AppError(
            'La funcion respondio, pero el perfil no quedo guardado en Firestore. Intenta de nuevo.'
          );
        }

        showToast(t('users.toast.created'));
        router.replace('/(protected)/(tabs)/users');
        return;
      }

      if (id) {
        const payload = toUpdatePayload({
          mode,
          isAdmin,
          displayName,
          firstName,
          middleName,
          lastName,
          secondLastName,
          password,
          email: generatedEmailPreview,
          role: finalRole,
          congregationId,
          gender: selectedGender,
          phone,
          serviceAssignments: finalServiceAssignments,
          privileges: finalPrivileges,
          participation: participationChanged ? participation : undefined,
          meetingParts: meetingPartsChanged ? meetingParts : undefined,
          monthlyLimits: monthlyLimitsChanged ? monthlyLimits : undefined,
          responsibilities,
          permissions,
        });

        await updateUserByAdmin({ uid: id, data: payload });

        let passwordMetadataPending = false;
        if (isAdmin && newPassword.trim().length > 0) {
          try {
            const passwordResult = await updateUserPasswordByAdmin({
              uid: id,
              newPassword: newPassword.trim(),
            });
            passwordMetadataPending = passwordResult.passwordUpdated && !passwordResult.metadataUpdated;
          } catch (passwordError) {
            showAlert(
              t('users.form.partialTitle'),
              t('users.form.partialPassword', { error: formatFirestoreError(passwordError) })
            );
            resetSaving();
            return;
          }
        }

        const verifiedUser = await getUserById(id, { forceServer: true });

        if (!verifiedUser) {
          throw new AppError('La funcion respondio, pero no se pudo confirmar el usuario actualizado.');
        }

        if (isAdmin) {
          const expectedPrivileges = finalPrivileges;
          const privilegesMismatch =
            Boolean(verifiedUser.privileges?.isElder) !== Boolean(expectedPrivileges.isElder) ||
            Boolean(verifiedUser.privileges?.isMinisterialServant) !== Boolean(expectedPrivileges.isMinisterialServant) ||
            Boolean(verifiedUser.privileges?.isRegularPioneer) !== Boolean(expectedPrivileges.isRegularPioneer) ||
            Boolean(verifiedUser.privileges?.isAuxiliaryPioneer) !== Boolean(expectedPrivileges.isAuxiliaryPioneer);
          const savedAssignments = verifiedUser.serviceAssignments ?? [];
          const assignmentsMismatch =
            savedAssignments.length !== finalServiceAssignments.length ||
            finalServiceAssignments.some((assignment) =>
              !savedAssignments.some((saved) => assignmentKey(saved) === assignmentKey(assignment))
            );

          if (privilegesMismatch || assignmentsMismatch) {
            throw new AppError(
              'La funcion respondio, pero Firestore no reflejo los nombramientos o cargos actualizados. Intenta de nuevo.'
            );
          }
        }

        if (passwordMetadataPending) {
          showAlert(
            t('users.form.partialTitle'),
            t('users.form.partialMetadata')
          );
        } else {
          showToast(t('users.toast.updated'));
        }
        router.replace('/(protected)/(tabs)/users');
        return;
      }

      router.back();
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    } finally {
      resetSaving();
    }
  };

  return {
    mode,
    state: {
      displayName,
      firstName,
      middleName,
      lastName,
      secondLastName,
      password,
      newPassword,
      showPassword,
      showNewPassword,
      role,
      gender,
      phone,
      servicePositionDraft,
      serviceDepartmentDraft,
      serviceAssignments,
      participation,
      meetingParts,
      monthlyLimits,
      privileges,
      permissions,
      planUsage,
      errors,
      loading,
      loadingProfile,
      saving,
      canEdit,
      isAdmin,
      generatedEmailPreview,
      positionOptions,
      selectedDraftAssignment,
      requiresAdminElder,
      allowedPermissionLabels,
    },
    actions: {
      setDisplayName,
      setFirstName,
      setMiddleName,
      setLastName,
      setSecondLastName,
      setPassword,
      setNewPassword,
      setRole: updateRole,
      setGender,
      setPhone,
      setServicePositionDraft: updateServicePositionDraft,
      setServiceDepartmentDraft: updateServiceDepartmentDraft,
      togglePasswordVisibility: () => setShowPassword((value) => !value),
      toggleNewPasswordVisibility: () => setShowNewPassword((value) => !value),
      handleCopyValue,
      addServiceAssignment,
      removeServiceAssignment,
      setParticipation: value => { setParticipation(value); setParticipationChanged(true); },
      toggleMeetingPart: (part) => {
        setMeetingParts((current) =>
          current.includes(part) ? current.filter((entry) => entry !== part) : [...current, part]);
        setMeetingPartsChanged(true);
      },
      setMonthlyLimit: (kind, limit) => {
        setMonthlyLimits((current) => ({ ...current, [kind]: limit }));
        setMonthlyLimitsChanged(true);
      },
      togglePrivilege,
      togglePermission,
      toggleTerritoryPermission,
      isPositionOccupied,
      isDepartmentOccupied,
      isDraftAssignmentUnavailable,
      handleSave,
    },
  };
};
