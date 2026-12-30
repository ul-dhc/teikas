# Anonymous site feedback

The shared header opens the native dialog in `src/components/Feedback.astro`.
It captures `location.href` when opened, including query filters and the hash.
There is no email field, account lookup, analytics payload, or identity column.

The script is one web app, deployed under the DHC Google account, executing as
the owner with access set to **Anyone**. It has two parts behind the same
`/exec` address:

- `Code.gs` receives anonymous reports and appends them to the fixed private
  spreadsheet. It never answers with spreadsheet contents.
- `Stats.gs` serves the private dashboard (`/teikas/stats/`, see below). It
  does return the stored reports, to anyone who signs in with the password.

So the address is not write-only, and the access setting **Anyone** only means
that anyone may call it: the dashboard is protected by the password alone.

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
receiver validates fields, applies a honeypot and a 30-report global
per-minute cap, and serializes writes. These basic controls do not replace
stronger spam protection if volume grows.

- Text of a visitor (the description, the address, the request ID) gets an
  apostrophe in front when it is written. The sheet then keeps it as written:
  no formula, and no number or date made of `00123` or `12.05.2026`. The sheet
  does not show the apostrophe.
- A request ID has the shape of a UUID. The ID of a stored report is kept in
  the script cache for six hours, so a retry is recognised without opening the
  sheet; after that the sheet is searched.
- The cap is looked at before the lock is taken and the sheet is opened, so a
  flood of requests over the cap costs little and does not hold up the others.

## Private statistics

`Stats.gs` serves `/teikas/stats/`. The page asks for reports and visits in
separate requests, so reports appear even when GoatCounter is slow. Pages and
the script can be deployed in either order.

Script Properties (Project Settings in the script editor):

- `TEIKAS_STATS_PASSWORD`: the password. It must have at least 16 characters,
  the year included; sign-in answers "not configured" for a shorter one. A
  trailing four-digit year is replaced by the current year in Europe/Riga, so
  `…random-part-2026` is entered as `…random-part-2027` next year. The year is
  public: the part in front of it has to be long and random.
- `GOATCOUNTER_API_TOKEN`: a key that may read the statistics of
  `ludhc.goatcounter.com`. Run `checkTeikasStatsConnection` once in the editor
  to authorise the connection and to check the key.

A sign-in gives a session of 30 minutes, kept in the script cache. Changing the
password ends every session. The page works only at
`https://dhc.lu.lv/teikas/stats/` (or a local server); from another address,
the GitHub Pages copy for one, it shows that address instead of the form.

Limits of sign-in: a web app cannot tell its callers apart, so the limits are
shared by everyone, the owner included. They count wrong passwords only: at
most 5 in a minute, 20 in an hour and 40 in six hours (160 a day). A right
password does not use a place. When a limit is used up, sign-in is refused
until the window ends, for the right password as well. If someone has used the
limits up on purpose, run `resetTeikasStatsLimits` in the script editor. The
log of the script (Executions) names each window that reached its limit. The
counters have a lock of their own, so a flood of reports cannot keep the owner
from signing in.

This does not replace a sign-in with Google accounts. The stronger setup is a
second deployment that executes as the user and is restricted to named
accounts, with the dashboard checking `Session.getActiveUser()`; the password
would then go.

GoatCounter allows 500 requests an hour. Reading one period takes about one
request per 40 visited pages, so results are cached for 2 minutes, and for one
second per visited page once there are more than 120.
`STATS_SINCE` is the first day of the all-time period; move it back if TEIKAS
visits were counted earlier.

## Deployment

The site is static. Any change to the endpoint build variable requires a new
build. Google deployment changes require a new deployed script version.

`STATS_VERSION` in `Stats.gs` is sent in every reply of the statistics part,
and the page expects `expectedStatsVersion` (`src/lib/endpoints.js`; a test
keeps the two equal). When the script is older, the status line of the page
says so. Raise both together when the page needs something that an older
script lacks, and add a row:

| Deployed | Script version | `STATS_VERSION` | Commit | Changes |
| --- | --- | --- | --- | --- |
| 5 November 2026 | 1 | none | not recorded | First deployment (feedback receiver) |

Later deployments were not recorded. From now on, add a row for each one: the
date, the version number of the Google deployment, the value of `STATS_VERSION`
and the commit that was copied into the script editor.

The page enforces the address of the script: the password and the session
token go only to `https://script.google.com/macros/s/<id>/exec`.
