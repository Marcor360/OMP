import { render } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { MyOutgoingTalksCard } from '@/src/modules/assignments/components/MyOutgoingTalksCard';
import { getMyUpcomingOutgoingTalks } from '@/src/modules/assignments/services/outgoing-talks.service';
import type { OutgoingTalk } from '@/src/modules/assignments/types/outgoing-talks.types';

jest.mock('@/src/modules/assignments/services/outgoing-talks.service', () => ({ getMyUpcomingOutgoingTalks: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const talk = {
  id: 't1',
  congregationId: 'c1',
  speakerUserId: 'u1',
  speakerName: 'Hermano',
  destinationCongregationName: 'Congregación Norte',
  talkDate: '2099-01-03',
  talkTime: '10:00',
  weekStartDate: '2098-12-29',
  weekEndDate: '2099-01-04',
  status: 'scheduled',
  createdBy: 'admin',
} as OutgoingTalk;

const renderCard = () => render(
  <MyOutgoingTalksCard congregationId="c1" uid="u1" reloadToken={0} />,
  { wrapper: I18nProvider }
);

it('lists the speaker own upcoming talks', async () => {
  jest.mocked(getMyUpcomingOutgoingTalks).mockResolvedValue([talk]);
  const { findByText } = await renderCard();

  expect(await findByText('Tus salidas a discursar')).toBeTruthy();
  expect(await findByText('Congregación Norte')).toBeTruthy();
  expect(getMyUpcomingOutgoingTalks).toHaveBeenCalledWith('c1', 'u1');
});

it('renders nothing when there are no talks', async () => {
  jest.mocked(getMyUpcomingOutgoingTalks).mockResolvedValue([]);
  const { queryByText } = await renderCard();

  expect(queryByText('Tus salidas a discursar')).toBeNull();
});
