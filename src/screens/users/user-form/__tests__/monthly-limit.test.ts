import { monthlyLimitOptions } from '../monthly-limit';

describe('monthlyLimitOptions', () => {
  it('ofrece del 1 al 8 y sin tope', () => {
    expect(monthlyLimitOptions(2)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 31]);
  });
  it('muestra también un valor guardado distinto', () => {
    expect(monthlyLimitOptions(12)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 12, 31]);
  });
});
