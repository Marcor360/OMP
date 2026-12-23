import { render } from '@testing-library/react-native';

import { EventCard } from '@/src/components/cards/EventCard';
import { I18nProvider } from '@/src/i18n/index';
import type { CongregationEvent } from '@/src/types/event';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const at = (iso: string) => ({ toDate: () => new Date(iso) });

it('shows the date range without placeholder braces', async () => {
  const event = {
    id: 'e1', type: 'asamblea_regional', title: 'Asamblea', color: '#7C3AED',
    startDate: at('2027-01-02T12:00:00-06:00'), endDate: at('2027-01-04T12:00:00-06:00'),
  } as unknown as CongregationEvent;
  const { findByText, queryByText } = await render(<EventCard event={event} />, { wrapper: I18nProvider });
  expect(await findByText(/Del 2 de enero al 4 de enero/)).toBeTruthy();
  expect(queryByText(/[{}]/)).toBeNull();
});
