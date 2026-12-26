import { act, fireEvent, render } from '@testing-library/react-native';

import { PreachingReportReminderButton } from '@/src/components/preaching/PreachingReportReminderButton';
import { remindMissingPreachingReports } from '@/src/services/preaching-report-reminder.service';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/src/i18n/index', () => ({
  useI18n: () => ({ t: (key: string, params?: object) => params ? `${key} ${JSON.stringify(params)}` : key }),
}));
jest.mock('@/src/utils/errors/errors', () => ({ formatFirestoreError: () => 'causa' }));
jest.mock('@/src/utils/ui/alerts', () => ({ confirmAlert: jest.fn(), showAlert: jest.fn() }));
jest.mock('@/src/services/preaching-report-reminder.service', () => ({ remindMissingPreachingReports: jest.fn() }));
jest.mock('@/src/services/preaching-report.service', () => ({
  getCurrentMonthId: () => '2026-12',
  shiftMonthId: () => '2026-11',
}));

const renderButton = (monthId = '2026-11', missing = 3) =>
  render(<PreachingReportReminderButton monthId={monthId} monthName="noviembre" missing={missing} />);

describe('PreachingReportReminderButton', () => {
  beforeEach(() => jest.clearAllMocks());

  it('asks first and reports how many people were reminded', async () => {
    jest.mocked(confirmAlert).mockResolvedValue(true);
    jest.mocked(remindMissingPreachingReports).mockResolvedValue({ missing: 3, reminded: 2 });
    const view = await renderButton();
    await act(async () => { fireEvent.press(view.getByRole('button')); });

    expect(remindMissingPreachingReports).toHaveBeenCalledWith('2026-11');
    expect(showAlert).toHaveBeenCalledWith(
      'preachingReminder.doneTitle', expect.stringContaining('preachingReminder.partial {"reminded":2,"skipped":1}')
    );
  });

  it('sends nothing when the person cancels', async () => {
    jest.mocked(confirmAlert).mockResolvedValue(false);
    const view = await renderButton();
    await act(async () => { fireEvent.press(view.getByRole('button')); });
    expect(remindMissingPreachingReports).not.toHaveBeenCalled();
  });

  it('shows the cause when it fails', async () => {
    jest.mocked(confirmAlert).mockResolvedValue(true);
    jest.mocked(remindMissingPreachingReports).mockRejectedValue(new Error('x'));
    const view = await renderButton();
    await act(async () => { fireEvent.press(view.getByRole('button')); });
    expect(showAlert).toHaveBeenCalledWith('common.error', 'causa');
  });

  it.each([['2026-11', 0], ['2026-10', 3]])('is hidden for %s with %i missing', async (monthId, missing) => {
    const view = await renderButton(monthId, missing);
    expect(view.queryByRole('button')).toBeNull();
  });
});
