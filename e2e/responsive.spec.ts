import { expect, type Page } from '@playwright/test';

import { seedMembers, test } from './fixtures';

const SLOW = { timeout: 20_000 };
const SCREENS = ['/', '/meetings', '/assignments', '/preaching', '/users', '/cleaning', '/profile', '/settings', '/users/create', '/meetings/manage', '/print'];
const WIDTHS = [320, 768, 2560];

/** Lo que se sale de la ventana sin estar dentro de una zona que se desliza de lado. */
const findOverflow = (page: Page) => page.evaluate(() => {
  const scrollsSideways = (element: Element): boolean => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth + 1) return true;
    }
    return false;
  };
  return [...document.querySelectorAll('#root *')]
    .filter((element) => element.checkVisibility() && !element.closest('[aria-hidden=true]'))
    .filter((element) => {
      const { left, right, width } = element.getBoundingClientRect();
      return width > 1 && (right > innerWidth + 1 || left < -1) && !scrollsSideways(element);
    })
    .map((element) => (element.textContent || element.tagName).slice(0, 40));
});

test('every main screen fits from a small phone to a very wide monitor', async ({ environment, openSession }) => {
  test.setTimeout(150_000);
  const { members } = await seedMembers(environment, ['admin']);
  const page = await openSession(members.admin);
  for (const path of SCREENS) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible(SLOW);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => findOverflow(page), `${path} a ${width} px`).toEqual([]);
    }
  }
});

test('the people list uses columns and side margins on a very wide monitor', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['admin', 'user', 'elder']);
  const page = await openSession(members.admin, { path: '/users' });
  const card = (name: string) => page.getByRole('button', { name: new RegExp(name) }).boundingBox();
  await page.setViewportSize({ width: 2560, height: 1200 });
  await expect(page.getByText(members.user.displayName)).toBeVisible(SLOW);
  const [first, second] = [await card(members.admin.displayName), await card(members.elder.displayName)];
  expect(first!.x).toBeGreaterThan(200);
  expect(second!.y).toBe(first!.y);
  expect(second!.x).toBeGreaterThan(first!.x + first!.width);
});
