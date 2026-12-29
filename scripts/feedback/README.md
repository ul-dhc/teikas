# Anonymous site feedback

The shared header opens the native dialog in `src/components/Feedback.astro`.
It captures `location.href` when opened, including query filters and the hash.
There is no email field, account lookup, analytics payload, or identity column.

The receiver is `Code.gs`, deployed under the DHC Google account as a web app
executing as the owner with access set to **Anyone**. It can append reports to
the fixed private spreadsheet; it does not expose spreadsheet contents.

Spreadsheet: https://docs.google.com/spreadsheets/d/1IgdN_Y-OnftFJkTMwNr2PLCvxlqYWhCDtNu03rV_5GQ/edit
Tab: `Ziņojumi`; columns: timestamp, kind, description, page URL, status, request ID.

The owner authorized and deployed version 1 on 5 November 2026. The public
write-only `/exec` URL is the default in `src/components/Feedback.astro` and can
be overridden with the Astro build variable `PUBLIC_FEEDBACK_ENDPOINT`.
This URL is not a credential. A missing or invalid endpoint never produces a
false success message.

Submission uses a normal POST into a hidden iframe. The receiver acknowledges
with `postMessage` after a successful sheet write. The client validates the
Google response origin and the random request ID. Failed/timed-out submissions
retain the draft; an identical retry reuses the ID and the receiver deduplicates
it. The page leaves out the longest filters from addresses above 20,000
characters and names them in `omitted`; the receiver cuts anything longer. The
receiver validates fields, stores user input as literal text, applies
a honeypot and a 30-report global per-minute cap, and serializes writes.
These basic controls do not replace stronger spam protection if volume grows.

## Private statistics

`Stats.gs` serves `/teikas/stats/`. The page asks for reports and visits in
separate requests, so reports appear even when GoatCounter is slow. Pages and
the script can be deployed in either order.

GoatCounter allows 500 requests an hour. Reading one period takes about one
request per 40 visited pages, so results are cached for 2 minutes, and for one
second per visited page once there are more than 120.
`STATS_SINCE` is the first day of the all-time period; move it back if TEIKAS
visits were counted earlier.

## Deployment

The site is static. Any change to the endpoint build variable requires a new
build. Google deployment changes require a new deployed script version.
