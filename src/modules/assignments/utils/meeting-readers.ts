import { MeetingProgramAssignment } from '@/src/types/meeting/program';

const normalizeText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export const isHospitalityMicrophonesControlledReader = (
  assignment: Pick<MeetingProgramAssignment, 'sectionKey' | 'title' | 'roleLabel'>
): boolean => {
  const roleLabel = normalizeText(assignment.roleLabel)?.toLowerCase();
  // Las reuniones guardadas antes perdian roleLabel; el titulo basta para reconocer el puesto.
  const isReaderLabel = !roleLabel || roleLabel === 'lector';
  const title = normalizeText(assignment.title)?.toLowerCase() ?? '';

  if (assignment.sectionKey === 'livingAsChristians') {
    return isReaderLabel && title === 'lector';
  }

  if (assignment.sectionKey.startsWith('weekendAssignments')) {
    return isReaderLabel && title.includes('lector del estudio');
  }

  return false;
};

export const markAssignmentAsHospitalityMicrophonesControlled = (
  assignment: MeetingProgramAssignment
): MeetingProgramAssignment => ({
  ...assignment,
  controlledBy: 'hospitalityMicrophones',
  lockedFromMeetingEditor: true,
  sourceModule: 'hospitalityMicrophones',
});
