import {
  buildPlanningWindow,
  getDefaultPlanningEndDate,
} from '@/src/services/planning/operational-planning-service';
import { formatDateKey } from '@/src/utils/dates/date-key';

describe('getDefaultPlanningEndDate', () => {
  it.each([
    ['2026-12-01', '2027-01-15'],
    ['2026-12-22', '2027-01-31'],
    ['2027-01-31', '2027-02-28'],
  ])('from %s suggests %s', (start, end) => {
    expect(formatDateKey(getDefaultPlanningEndDate(new Date(`${start}T10:00:00`)))).toBe(end);
  });

  it('never touches more than two calendar months', () => {
    for (let day = 1; day <= 365; day += 1) {
      const start = new Date(2027, 0, day);
      expect(buildPlanningWindow(start, getDefaultPlanningEndDate(start)).monthIds.length).toBeLessThanOrEqual(2);
    }
  });
});
