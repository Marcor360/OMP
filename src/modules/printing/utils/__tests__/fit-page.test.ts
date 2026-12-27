import { estimateLines, fitPage } from '../fit-page';

const fitRows = (rows: number) => fitPage({ rows, countLines: () => rows * 2, min: 8, max: 11 });

describe('fitPage', () => {
  it('uses the largest type and spreads the rows when there are few', () => {
    expect(fitRows(8).fontSize).toBe(11);
    expect(fitRows(8).padding).toBeGreaterThan(fitRows(18).padding);
  });

  it('reduces the type as rows are added, but never below the minimum', () => {
    expect(fitRows(26).fontSize).toBeLessThan(11);
    expect(fitRows(200).fontSize).toBe(8);
  });

  it('counts the extra lines of a long text in a narrow column', () => {
    expect(estimateLines('', 0.2, 10)).toBe(1);
    expect(estimateLines('Nombre bastante largo de una persona', 0.2, 10)).toBe(2);
  });
});
