import { presidesAt, type Participation, type PlannedMeetingType } from '@/functions/src/shared/participation';

export const chairmanMeetingTypes = ['midweek', 'weekend'] as const satisfies readonly PlannedMeetingType[];

/** Marca o desmarca presidir en un tipo de reunion sin tocar el otro. */
export function toggleChairman(profile: Participation, meetingType: PlannedMeetingType): Participation {
  const { chairmanOnly: _previous, ...rest } = profile;
  const presides = chairmanMeetingTypes.filter((type) => presidesAt(profile, type) !== (type === meetingType));
  const roles = rest.roles.filter((role) => role !== 'chairman');
  if (presides.length === 0) return { ...rest, roles };
  return {
    ...rest,
    roles: ['chairman', ...roles],
    ...(presides.length === 1 ? { chairmanOnly: presides[0] } : {}),
  };
}
