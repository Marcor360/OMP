import { logger } from 'firebase-functions/v2';

import { logOperationalMetric } from '../shared/observability.js';

jest.mock('firebase-functions/v2', () => ({ logger: { info: jest.fn() } }));

describe('logOperationalMetric', () => {
  it('registra solo contadores enteros no negativos', () => {
    logOperationalMetric('billing.stripe_webhook', { durationMs: 12.6, processed: 1, failed: -3 });
    expect(logger.info).toHaveBeenCalledWith('operational_metric', {
      metric: 'billing.stripe_webhook', durationMs: 13, processed: 1, failed: 0,
    });
  });

  it('omite los contadores que no aplican', () => {
    logOperationalMetric('dashboard.summary_refresh', { durationMs: Number.NaN, processed: 2 });
    expect(logger.info).toHaveBeenLastCalledWith('operational_metric', {
      metric: 'dashboard.summary_refresh', durationMs: 0, processed: 2,
    });
  });
});
