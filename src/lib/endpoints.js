// Where the pages may send their forms, and where the statistics page may be opened.
// The same rules stand in scripts/feedback/Code.gs and Stats.gs (tests/endpoints.test.js checks that).

// A Google Apps Script web app: the feedback receiver and the statistics gateway.
/** @param {unknown} url @returns {boolean} */
export const isScriptEndpoint = (url) =>
  typeof url === 'string' && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url);

// The origins at which the statistics gateway answers: the site, and a local development server.
/** @param {string} origin @returns {boolean} */
export const isStatsOrigin = (origin) =>
  /^(https:\/\/dhc\.lu\.lv|http:\/\/(127\.0\.0\.1|localhost):\d+)$/.test(origin);

export const statsAddress = 'https://dhc.lu.lv/teikas/stats/';

// The version of scripts/feedback/Stats.gs that the statistics page expects (STATS_VERSION in that file).
// An older script still works but lacks what the page offers; the page says so.
export const expectedStatsVersion = 2;
