// Deploy as a web app: execute as owner, accept anonymous submissions.
// Anonymous feedback writes; private statistics requests require server-side authentication.
const FEEDBACK_SHEET_ID = '1IgdN_Y-OnftFJkTMwNr2PLCvxlqYWhCDtNu03rV_5GQ';
const FEEDBACK_TYPES = ['error', 'suggestion', 'data'];
// The shape of a random request ID (crypto.randomUUID in the browser).
const FEEDBACK_REQUEST_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// Reports stored per minute, all visitors together.
const FEEDBACK_PER_MINUTE = 30;
// How long the ID of a stored report is remembered, so that a retry is recognised without the sheet.
// Six hours is the longest time CacheService keeps a value.
const FEEDBACK_ID_SECONDS = 21600;

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (String(p.action || '').startsWith('stats-')) return statsPost(p);
  const result = { type: 'teikas-feedback', requestId: String(p.requestId || ''), ok: false };
  let origin = '';
  try {
    const match = String(p.pageUrl || '').match(/^(https?:\/\/[^/]+)(\/[^?#]*)/);
    if (
      !match ||
      !/^(https:\/\/(dhc\.lu\.lv|ul-dhc\.github\.io)|http:\/\/(127\.0\.0\.1|localhost):\d+)$/.test(
        match[1],
      ) ||
      !match[2].startsWith('/teikas/')
    )
      throw new Error('Invalid page');
    origin = match[1];
    const description = String(p.description || '').trim();
    if (
      p.website ||
      !FEEDBACK_TYPES.includes(p.kind) ||
      description.length < 5 ||
      description.length > 5000 ||
      !FEEDBACK_REQUEST_ID.test(result.requestId)
    )
      throw new Error('Invalid submission');
    // What can be told without the sheet and without the lock is told first, so that a flood of requests
    // costs little and does not make the others wait.
    const cache = CacheService.getScriptCache();
    const minute = 'feedback:' + Math.floor(Date.now() / 60000);
    if (cache.get('feedback-id:' + result.requestId)) {
      // A retry of a report that is stored.
      result.ok = true;
      return feedbackAnswer(result, origin);
    }
    if (Number(cache.get(minute) || 0) >= FEEDBACK_PER_MINUTE) throw new Error('Busy');
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = SpreadsheetApp.openById(FEEDBACK_SHEET_ID).getSheetByName('Ziņojumi');
      if (!sheet) throw new Error('Missing sheet');
      // Retrying an unacknowledged request must not create a second report.
      const duplicate = sheet
        .getRange('F:F')
        .createTextFinder(result.requestId)
        .matchEntireCell(true)
        .findNext();
      if (!duplicate) {
        // Counted again under the lock: this count is the one that holds.
        const count = Number(cache.get(minute) || 0);
        if (count >= FEEDBACK_PER_MINUTE) throw new Error('Busy');
        cache.put(minute, String(count + 1), 120);
        const labels = { error: 'Kļūda', suggestion: 'Ieteikums', data: 'Datu precizējums' };
        // Every cell with text of a visitor gets an apostrophe in front, which makes the sheet keep it as
        // written: no formula, no number ('00123'), no date ('12.05.2026') that the sheet would convert.
        const literal = (value) => "'" + value;
        // A cell holds at most 50,000 characters. Cut a long address rather than lose the report.
        sheet.appendRow([
          new Date(),
          labels[p.kind],
          literal(description),
          literal(String(p.pageUrl).slice(0, 20000)),
          'Jauns',
          literal(result.requestId),
        ]);
      }
      cache.put('feedback-id:' + result.requestId, '1', FEEDBACK_ID_SECONDS);
      result.ok = true;
    } finally {
      lock.releaseLock();
    }
  } catch (_) {
    /* Return no sheet contents or internal error details. */
  }
  return feedbackAnswer(result, origin);
}

// The answer is a page that tells the opener, through postMessage, what happened.
function feedbackAnswer(result, origin) {
  const payload = JSON.stringify(result).replace(/</g, '\\u003c');
  const target = JSON.stringify(origin || 'https://dhc.lu.lv');
  return HtmlService.createHtmlOutput(
    '<!doctype html><script>window.top.postMessage(' + payload + ',' + target + ');</script>',
  ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doGet() {
  return ContentService.createTextOutput('TEIKAS feedback receiver');
}
