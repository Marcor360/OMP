import { getContentMaxWidth, getGridColumns } from '@/src/components/layout/content-width';

describe('getContentMaxWidth', () => {
  it('keeps forms and records readable on any screen', () => {
    expect([1440, 2560, 3840].map((width) => getContentMaxWidth('form', width))).toEqual([800, 800, 800]);
    expect([1440, 2560, 3840].map((width) => getContentMaxWidth('detail', width))).toEqual([1040, 1040, 1040]);
  });

  it('lets lists grow on very wide screens without reaching the edges', () => {
    expect([1920, 2560, 3840].map((width) => getContentMaxWidth('list', width))).toEqual([1600, 1920, 2400]);
  });
});

it('adds columns only when a whole card fits', () => {
  expect([320, 390, 768, 1024, 1440, 2560, 3840].map((width) => getGridColumns(width, 360))).toEqual([1, 1, 2, 2, 3, 5, 6]);
});
