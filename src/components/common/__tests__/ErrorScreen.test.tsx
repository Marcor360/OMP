import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

import { render } from '@testing-library/react-native';

import { ErrorScreen } from '@/src/components/common/ErrorScreen';

const SOURCE = join(__dirname, '../../..');

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));

const listComponents = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : listComponents(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });

it('conserva el título y el botón de volver', async () => {
  const view = await render(<ErrorScreen denied title="Usuarios" message="Sin permiso" />);

  expect(view.getByText('Usuarios')).toBeTruthy();
  expect(view.getByLabelText('Volver')).toBeTruthy();
  expect(view.getByText('Acceso denegado')).toBeTruthy();
});

it('ninguna pantalla se reemplaza por un error sin salida', () => {
  const allowed = [
    // Ofrece Reintentar antes de conocer la pantalla.
    'components/navigation/lazy-screen.tsx',
    // El inicio no tiene a dónde volver.
    'screens/dashboard/DashboardScreen.tsx',
    // Secciones dentro de una pantalla que ya tiene encabezado.
    'components/preaching/PreachingManagerPanel.tsx',
    'screens/preaching/TerritoriesManageScreen.tsx',
    'screens/preaching/territories-manage/MonthlyAssignmentSection.tsx',
    'screens/preaching/territories-manage/TerritoryCatalogSection.tsx',
  ];
  const offenders = listComponents(SOURCE)
    .filter((path) => /return \(?\s*<ErrorState\b/.test(readFileSync(path, 'utf8')))
    .map((path) => relative(SOURCE, path));

  expect(offenders.filter((path) => !allowed.includes(path))).toEqual([]);
});
