import { fireEvent, render } from '@testing-library/react-native';

import { TerritoryCatalogSection } from '@/src/screens/preaching/territories-manage/TerritoryCatalogSection';
import type { Territory } from '@/src/types/territory';
import { confirmAlert } from '@/src/utils/ui/alerts';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/src/i18n/index', () => ({ useI18n: () => ({ t: (key: string) => key, language: 'es' }) }));
jest.mock('@/src/utils/ui/alerts', () => ({ confirmAlert: jest.fn() }));

const territory = { id: 'territory_5', number: 5, description: 'Centro', status: 'active' } as Territory;

const renderCatalog = (permissions: { canCreate?: boolean; canEdit?: boolean; canArchive?: boolean }) => {
  const onSave = jest.fn(() => Promise.resolve(true));
  const onArchive = jest.fn(() => Promise.resolve());
  return render(
    <TerritoryCatalogSection
      territories={[territory]}
      canCreate={false}
      canEdit={false}
      canArchive={false}
      {...permissions}
      saving={false}
      onSave={onSave}
      onArchive={onArchive}
    />
  ).then((view) => ({ view, onSave, onArchive }));
};

describe('TerritoryCatalogSection', () => {
  it('edits the description in place and keeps the number', async () => {
    const { view, onSave } = await renderCatalog({ canEdit: true });

    await fireEvent.press(view.getByRole('button', { name: 'common.editItemA11y' }));
    await fireEvent.changeText(view.getByLabelText('territories.description'), ' Centro norte ');
    await fireEvent.press(view.getByText('forms.saveChanges'));

    expect(onSave).toHaveBeenCalledWith({ id: 'territory_5', number: 5, description: 'Centro norte' });
    expect(view.queryByText('forms.saveChanges')).toBeNull();
  });

  it('shows only the actions the person may do', async () => {
    const { view } = await renderCatalog({ canCreate: true });

    expect(view.getByText('territoriesManagement.saveTerritory')).toBeTruthy();
    expect(view.queryByRole('button', { name: 'common.editItemA11y' })).toBeNull();
    expect(view.queryByRole('button', { name: 'common.archiveItemA11y' })).toBeNull();
  });

  it.each([[true, 1], [false, 0]])('archives only after confirming (%s)', async (confirmed, times) => {
    jest.mocked(confirmAlert).mockResolvedValue(confirmed);
    const { view, onArchive } = await renderCatalog({ canArchive: true });

    await fireEvent.press(view.getByRole('button', { name: 'common.archiveItemA11y' }));

    expect(onArchive).toHaveBeenCalledTimes(times);
  });
});
