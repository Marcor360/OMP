import { expect } from '@playwright/test';

import { seedCongregation, seedMember, test } from './fixtures';
import { seedOrgChart } from './support/org-chart';

const SIZES = [{ width: 320, height: 640 }, { width: 820, height: 1180 }, { width: 2560, height: 1300 }];

test('el organigrama cabe en cualquier pantalla y permite encontrar a una persona', async ({ environment, openSession }) => {
  const congregationId = await seedCongregation(environment);
  const member = await seedMember(environment, congregationId, 'cleaningUser');
  await seedOrgChart(environment, { congregationId });
  const page = await openSession(member, { path: '/org-chart' });

  for (const size of SIZES) {
    await page.setViewportSize(size);
    await expect(page.getByText('Carlos Coordina')).toBeInViewport();
    await expect(page.getByText('Saúl Secretario')).toBeInViewport();
    for (const area of ['Limpieza', 'Predicación']) {
      const box = await page.getByRole('heading', { name: area }).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
    }
  }

  await expect(page.getByText('Tus funciones: Encargado de Limpieza')).toBeVisible();
  await expect(page.getByText('Tú', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generar organigrama' })).toHaveCount(0);

  const search = page.getByPlaceholder('Buscar persona o área');
  await search.fill('pedro');
  await expect(page.getByRole('heading', { name: 'Predicación' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Limpieza' })).toHaveCount(0);
  await search.fill('nadie');
  await expect(page.getByText('Sin resultados para “nadie”')).toBeVisible();
});
