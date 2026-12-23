import { toMidweekMeeting } from '@/src/services/meetings/midweek-meeting.mapper';

jest.mock('firebase/firestore', () => {
  class Timestamp {
    date: Date;
    constructor(date: Date) { this.date = date; }
    static fromDate(date: Date) { return new Timestamp(date); }
    static now() { return new Timestamp(new Date()); }
    toDate() { return this.date; }
    toMillis() { return this.date.getTime(); }
  }
  return { Timestamp };
});

const REQUIRED = ['treasuresOfTheBible', 'applyYourselfToTheFieldMinistry', 'livingAsChristians'];
const section = (id: string) => ({ id, title: id, items: [] });
const sectionIds = (midweekSections?: unknown) =>
  toMidweekMeeting('c1', 'm1', { startDate: new Date(), midweekSections }).midweekSections.map(({ id }) => id);

it('reads a meeting that has no optional sections', () => {
  expect(sectionIds(REQUIRED.map(section))).toEqual(REQUIRED);
  expect(sectionIds()).toEqual(REQUIRED);
});

it('keeps the optional and dynamic sections that were saved', () => {
  expect(sectionIds([section('zoom'), section('dynamic-1')])).toEqual([...REQUIRED, 'zoom', 'dynamic-1']);
});
