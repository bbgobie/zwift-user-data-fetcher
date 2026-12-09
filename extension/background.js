import { DEFAULT_LOOKBACK_DAYS, fetchRider } from './data.mjs';

const extensionApi = globalThis.browser ?? globalThis.chrome;

extensionApi.runtime.onMessage.addListener((message) => {
  if (message?.type !== 'fetch-rider') return undefined;

  return fetchRider(message.riderId, message.lookbackDays ?? DEFAULT_LOOKBACK_DAYS)
    .then((data) => ({ ok: true, data }))
    .catch((error) => ({ ok: false, error: error.message || 'Could not load rider data.' }));
});
