import { render } from '@testing-library/react-native';

import { PreachingManagerPanel } from '@/src/components/preaching/PreachingManagerPanel';
import { usePreachingManagerReports } from '@/src/hooks/usePreachingManagerReports';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/src/i18n/index', () => ({ useI18n: () => ({ t: (key: string) => key, formatDate: () => 'mes' }) }));
jest.mock('@/src/utils/dates/dates', () => ({ formatDateTime: () => 'fecha' }));
jest.mock('@/src/hooks/usePreachingManagerReports', () => ({ usePreachingManagerReports: jest.fn() }));
jest.mock('@/src/services/preaching-report.service', () => ({
  getCurrentMonthId: () => '2026-12',
  shiftMonthId: (monthId: string) => monthId,
}));
jest.mock('@/src/services/preaching-report-reminder.service', () => ({ remindMissingPreachingReports: jest.fn() }));
jest.mock('@/src/services/preaching-report-download', () => ({ downloadPreachingReport: jest.fn() }));

const renderPanel = async (missingCount: number) => {
  jest.mocked(usePreachingManagerReports).mockReturnValue({
    monthId: '2026-12',
    submissions: [],
    missingUsers: Array.from({ length: missingCount }, (_, index) => ({ uid: `u${index}`, displayName: `Persona ${index}` })),
    summary: {},
    loading: false,
    error: null,
    ready: true,
  } as unknown as ReturnType<typeof usePreachingManagerReports>);
  return render(<PreachingManagerPanel congregationId="cong-1" enabled />);
};

describe('PreachingManagerPanel', () => {
  it('draws only part of a long list and keeps the full count', async () => {
    const view = await renderPanel(270);

    expect(view.getByText('Persona 0')).toBeTruthy();
    expect(view.queryByText('Persona 269')).toBeNull();
    expect(view.getByText('270')).toBeTruthy();
    expect(view.getByText('fieldService.managerPanel.noReports')).toBeTruthy();
  });

  it('shows the completed message when nobody is missing', async () => {
    const view = await renderPanel(0);

    expect(view.getByText('fieldService.managerPanel.allSubmittedTitle')).toBeTruthy();
  });
});
