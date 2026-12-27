import { isValidPhone, normalizePhone } from '@/src/utils/users/phone';

it.each(['5512345678', '+52 55 1234 5678', '(55) 1234-5678', '1234567'])('accepts %s', (phone) => {
  expect(isValidPhone(phone)).toBe(true);
});

it.each(['', '123456', '1234567890123456', '55 1234 abcd', '55+12345678', '5512345678 ext 2', '1 - - - - - - - - - 234567'])(
  'rejects "%s"', (phone) => {
    expect(isValidPhone(phone)).toBe(false);
  });

it('removes spare spaces', () => {
  expect(normalizePhone('  55  1234   5678 ')).toBe('55 1234 5678');
});
