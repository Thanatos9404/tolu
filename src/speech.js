import { ServiceError, locales } from './sarvam.js';
import { readout } from '../public/lib/readout.js';

// Validate all synthesized text before reserving the request's quota.
// Only locale, enumerated units and bounded numeric fields affect a readout.
export function sentence(d) {
  if (!locales.includes(d?.lang)) throw new ServiceError('invalid', 400);
  try {
    return readout(d);
  } catch (error) {
    if (error instanceof RangeError) throw new ServiceError('invalid', 400);
    throw error;
  }
}

