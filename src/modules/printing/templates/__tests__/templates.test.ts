import { renderAttendants } from '../attendants';
import { renderCleaning } from '../cleaning';
import { renderMidweek } from '../midweek';
import { renderOrgChart } from '../org-chart';
import { renderPreachingGroups } from '../preaching-groups';
import {
  assembly, attendantItems, cleaningTurns, datedContext, midweekPrograms, orgChart, preachingGroups, printContext,
} from './print-fixtures';

const count = (document: string, text: string): number => document.split(text).length - 1;

describe('printed lists', () => {
  it('prints one row per meeting and a heading per month when there are several', () => {
    const oneMonth = renderAttendants(attendantItems(1), [], datedContext(1));
    const threeMonths = renderAttendants(attendantItems(3), [], datedContext(3));

    expect(oneMonth).toContain('Enero de 2027');
    expect(count(oneMonth, 'class="month"')).toBe(0);
    expect(threeMonths).toContain('Enero – Marzo de 2027');
    expect(count(threeMonths, 'class="month"')).toBe(3);
    expect(count(threeMonths, 'class="weekend"') + count(threeMonths, 'class="midweek"'))
      .toBe(new Set(attendantItems(3).map(({ meetingDate }) => meetingDate)).size);
  });

  it('places the assembly between the meetings before and after it', () => {
    const document = renderCleaning(cleaningTurns(1), [assembly], datedContext(1));
    const positions = ['<b>9</b>', 'Asamblea de circuito', '<b>20</b>'].map((text) => document.indexOf(text));

    expect(positions).not.toContain(-1);
    expect(positions).toEqual([...positions].sort((left, right) => left - right));
  });

  it('only shows the columns that the published list uses', () => {
    expect(renderAttendants(attendantItems(1), [], datedContext(1))).not.toContain('Audio y video');
  });

  it('numbers the midweek parts and keeps the reader next to the Bible study', () => {
    const document = renderMidweek(midweekPrograms(1).slice(0, 1), [], datedContext(1));

    expect(document).toMatch(/class="number">8<\/span>\s*<span class="title">Estudio bíblico de la congregación/);
    expect(document).not.toContain('class="number">9<');
    expect(document).toContain('Gael Glaciar &amp; Hilario Arboleda');
  });

  it('prints the time of each midweek part only when the start time is given', () => {
    const [week] = midweekPrograms(1);
    const times = (startMinutes?: number, program = week) =>
      [...renderMidweek([program], [], { ...datedContext(1), startMinutes }).matchAll(/class="time">([^<]*)</g)].map(([, time]) => time);

    expect(times()).toEqual([]);
    expect(times(19 * 60)).toEqual([
      '7:00', '7:05', '7:06', '7:16', '7:26', '7:31', '7:35', '7:40', '7:46', '7:50', '8:05', '', '8:35', '8:38',
    ]);

    const [treasures, ...rest] = week.sections;
    const withoutMinutes = { ...week, sections: [
      { ...treasures, parts: treasures.parts.map((part) => ({ ...part, minutes: undefined })) }, ...rest,
    ] };
    expect(times(19 * 60, withoutMinutes).filter(Boolean)).toEqual(['7:00', '7:05', '7:06']);
  });

  it('leaves room to write what the program does not have yet', () => {
    const [{ dateKey, sections }] = midweekPrograms(1);
    const document = renderMidweek([{ dateKey, sections, bibleReading: '' }], [], datedContext(1));

    expect(count(document, 'class="blank"')).toBe(3);
    expect(count(document, 'Canción ______')).toBe(3);
    expect(document).not.toContain('class="reading"');
  });

  it('prints groups and the chart by people, without a period', () => {
    const groups = renderPreachingGroups(preachingGroups(3), printContext);
    const chart = renderOrgChart(orgChart, printContext);

    expect(count(groups, '<li>')).toBe(54);
    expect(chart).toContain('Coordinador');
    expect(groups + chart).not.toContain('class="period"');
  });

  it('escapes names so they can never add markup', () => {
    const document = renderCleaning(
      [{ dateKey: '2027-01-02', isWeekend: true, groupName: '<img src=x onerror=alert(1)>', members: ['Ana & "Luz"'] }],
      [], datedContext(1)
    );

    expect(document).not.toContain('<img');
    expect(document).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(document).toContain('Ana &amp; &quot;Luz&quot;');
  });
});
