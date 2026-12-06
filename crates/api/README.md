# unwrapped-api

Optional backend for SITCON 2027 Unwrapped (axum + sqlx + Postgres 17). The contract is
`docs/contracts/openapi.yaml`; `tests/openapi_contract.rs` fails when the served API drifts
from it.

## Running the tests locally

The library tests (`src/**/tests.rs`) use `#[sqlx::test]`: each test gets its own throwaway
database, created through `DATABASE_URL`, so they need a running Postgres. CI provides one.
Locally:

```sh
DB_PORT=54873 docker compose up -d db        # any free host port
export DATABASE_URL=postgres://unwrapped:unwrapped@localhost:54873/unwrapped
export TEST_DATABASE_URL=$DATABASE_URL       # tests/db.rs; it skips when unset
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test -p unwrapped-api
docker compose down                          # when done
```

Without `DATABASE_URL` the `sqlx::test` cases fail rather than skip. The integration tests
under `tests/` that need no database (contract, CORS, rate limits, log masking, T1
regressions) still pass.

## Client IP and rate limits

Every operation has its own per-IP token bucket (`x-rate-limit` in the contract: `burst`
requests, refilled at `per_second`). Over the limit the answer is 429 with `Retry-After`.

- **Client IP.** `X-Forwarded-For` is read only when the TCP peer is in `TRUSTED_PROXIES`; the
  client is then the right-most hop that is not itself a trusted proxy. With no such hop the
  key is the peer. `X-Real-IP` and `Forwarded` are never read.
- **IPv6.** Clients are keyed by their /64.
- **`TRUSTED_PROXIES`** is required in production: the ingress's IPs or CIDRs, comma
  separated, or the literal `none` when clients connect directly. Forgetting it behind a proxy
  would put every user in one bucket, so the server refuses to start without it.

Limits sized for conference NAT (hundreds of people behind one address at the venue):

| Operation | Burst | Per second | Why |
| --- | --- | --- | --- |
| `POST /v1/github/token` | 30 | 1 | One login per attendee; PKCE means a stolen code is useless without its verifier. |
| `POST /v1/github/revoke` | 60 | 2 | Its own bucket, twice as lenient: a 429 here would leave a grant on the user's account. |
| `POST /v1/questions` | 30 | 0.5 | Attendees post questions from the venue Wi-Fi on 3/13. Spam is held back by the checks below, not by the IP. |
| `POST /v1/cards` | 30 | 0.5 | Same venue NAT as questions: hundreds of attendees make their README card from one address. |
| `POST /v1/twins` | 15 | 0.25 | Same venue NAT. |
| `POST /v1/groups`, `POST /v1/groups/{code}/members` | 15 | 0.25 | Same venue NAT. Creating is also capped at 3 groups per GitHub identity per day. |

Every other operation uses the numbers in the contract's `x-rate-limit`.

## Identity tickets

After a successful `POST /v1/github/token` the server reads the user once (`GET /user` with the
new token) and adds `identity_ticket` and `identity_ticket_expires_at` to GitHub's response. The
ticket is `base64url(payload).base64url(signature)`: version 1, the 32-byte identity HMAC (what
groups and cards store), and the expiry (2 hours); signed with HMAC-SHA256 under a key derived
from `HMAC_SECRET` with its own label (`github::ticket`). `Authorization: Ticket <ticket>` is
accepted wherever `Authorization: GitHub <token>` is (groups create, join and leave; cards bind
and delete) and is checked without calling GitHub. When `/user` fails, the token response comes
back without a ticket. Tickets are never stored or logged; rotating `HMAC_SECRET` voids them.

## Server-rendered cards (B6a)

`POST /v1/cards` stores only the fields drawn on the card; celebrity and agent names are
looked up by id from embedded content, never taken from the client. Text is checked once more
on the server (length, control characters, secret-like strings, URLs, emails) and refused with
422 when it fails.

- `GET /v1/cards/{id}/readme.svg` (495x195): askama template, text laid out with the bundled
  Noto Sans TC (`assets/fonts/`) and converted to paths by usvg, so GitHub camo needs no font.
  No `<text>`, script or external reference. `Cache-Control: public, max-age=300`.
- `GET /v1/cards/{id}/og.png` (1200x630): rendered by resvg. `Cache-Control: public, max-age=86400`.
- `GET /s/{id}`: HTML with OG and Twitter meta that redirects (meta refresh and JS) to
  `FRONTEND_URL?utm_source=share&utm_medium=card&utm_content=<utm_content or card-<kind>>`.
- Deleting (delete token, or `Authorization: GitHub` / `Ticket` when the card was bound on create) wipes
  the content and keeps a tombstone, so all three URLs answer 410; `/s/{id}` then sends people
  to the frontend home.
- Rendered images sit in a per-instance in-memory LRU (64 MB). Every request reads the row
  first, so a deleted card is 410 on every instance; a CDN in front must be purged separately
  (or wait out `max-age`).

Card copy comes from `packages/content/data/server-copy.json`, exported from the copy deck
(`pnpm --filter @unwrapped/content export:server-copy`). Templates are in `assets/templates/`;
the logo is the `brand_logo.svg` partial, a wordmark until the optimised KV logo exists.
Snapshots live in `src/cards/tests/snapshots/`; refresh with `UPDATE_SNAPSHOTS=1`.

## Question wall anti-spam (independent of IP)

- **Duplicates.** A question whose normalized text (lowercase, letters and digits only, so case,
  spacing, punctuation and emoji are ignored) matches one submitted in the last 10 minutes, in
  any status, is refused with 409 `conflict`: "Someone just asked this. Try asking it a
  different way, or wait a few minutes." Identical submissions racing each other are
  serialized by an advisory lock, so only one is stored.
- **Per-source cap (D3-2).** One source may have at most `QUESTIONS_PENDING_PER_SOURCE`
  (default 40) questions pending. The source is the client key (IP, IPv6 /64), so a venue
  NAT counts as one source; 40 leaves room for a busy hall while a flooder from one network
  stops at 40.
- **Queue cap.** While `QUESTIONS_PENDING_MAX` questions (default 2000) wait for moderation,
  new submissions get 429. It is the last line of defence now that each source is capped; a
  warning is logged once the queue passes 80%.
- Both caps answer 429 `rate-limited` with `Retry-After: 60` and the same detail: "The
  question queue is busy. Please try again in a minute." Approving or rejecting frees slots.
- **Flood clean-up.** `POST /v1/admin/questions/{id}/reject-source` (admin token) rejects
  every pending question from the same source as `{id}` and returns `{"rejected": n}`.
- **Filters (D3-5, D3-6).** URL, email, secret and profanity checks run on a normalized copy:
  NFKC, default-ignorable code points removed (soft hyphen, ZWSP, ZWNJ, ZWJ, word joiner,
  bidi marks), `。`, `｡`, `[.]` and `(.)` read as `.`, whitespace collapsed. The stored and
  shown text is the submission minus control characters (turned into spaces) and bidi
  controls. Card verdicts and group names go through the same checks; group names also
  allow only letters, digits, single spaces and simple punctuation (1-40 characters).

The `detail` texts are meant to be shown to the user as is.

**Privacy.** A pending question carries `source_hash` = HMAC(`HMAC_SECRET`, Taipei day,
client key) for anti-abuse. The daily salt means sources cannot be linked across days, no IP
is stored, and the hash is deleted when the question is approved or rejected (and with the
row on delete or purge).

## Bodies without a CORS preflight

`POST /v1/github/revoke` and `POST /v1/events` also accept their JSON body with
`Content-Type: text/plain;charset=UTF-8` (or plain `text/plain`). The body is parsed as the
same JSON with the same validation, and a malformed body is 400. `text/plain` is a
CORS-safelisted content type, so the browser sends these as simple requests with no
preflight; that keeps `fetch(..., {keepalive: true})` on `pagehide` reliable. Any other
charset is refused, and `application/json` keeps working. Every other endpoint is JSON only.

## CORS origin patterns

Wildcards in `CORS_ALLOWED_ORIGIN_PATTERNS` work by allowlist (D3-9). A pattern is accepted
only when the domain right after its last `*.` is listed in `CORS_PATTERN_SUFFIXES`:

```sh
CORS_ALLOWED_ORIGIN_PATTERNS=https://*.unwrapped.pages.dev,https://pr-*.preview.sitcon.org
CORS_PATTERN_SUFFIXES=unwrapped.pages.dev,preview.sitcon.org
```

- Without `CORS_PATTERN_SUFFIXES`, any pattern stops the server at startup.
- The match is exact: `https://*.preview.sitcon.org` needs `preview.sitcon.org` listed;
  `sitcon.org` is not enough.
- Shared suffixes anyone can publish or register under (`pages.dev`, `github.io`, `com.tw`,
  `co.uk` and the rest of `config::MULTI_TENANT_SUFFIXES`) are refused even as entries, so a
  typo cannot reopen them.
- Production should prefer exact origins in `CORS_ALLOWED_ORIGINS`; patterns are meant for
  preview deployments.

## Question wall across instances

Approve, reject and delete send `NOTIFY unwrapped_question_wall` inside their transaction.
Every instance `LISTEN`s on a dedicated connection (reconnecting with backoff) and fans each
message out to its own SSE subscribers. After a listener reconnect, open streams are ended so
clients resume with `Last-Event-ID`.

SSE events on `GET /v1/questions/stream`:

```
event: question
id: <question id>
data: {"id":"<question id>","text":"…","approved_at":"2027-03-13T02:00:00Z"}

event: retract
data: {"id":"<question id>"}

: heartbeat
```

`retract` has no `id:` line, so `Last-Event-ID` keeps pointing at the last question received.
A retract sent while a client was disconnected is not replayed: on reconnect after a gap,
refetch `GET /v1/questions/approved` to rebuild the wall.

Stream limits (D3-4), all per instance:

| Variable | Default | Effect |
| --- | --- | --- |
| `SSE_MAX_STREAMS` | 1000 | Concurrent streams; over it, 503 with `Retry-After: 30`. |
| `SSE_MAX_STREAMS_PER_SOURCE` | 20 | Concurrent streams per client key (IP, IPv6 /64), sized so a venue NAT can run several walls; over it, 503. |
| `SSE_MAX_LIFETIME_SECS` | 1800 | A stream ends after 30 minutes; EventSource reconnects with `Last-Event-ID`. |

A disconnecting client frees its slot at once. EventSource does not retry after a 503, so the
wall page should reconnect itself after `Retry-After`. D4: set the ingress idle timeout above
the 25 s heartbeat and its connection limit above `SSE_MAX_STREAMS`.

## First-party event counter

`POST /v1/events` (`{name, card}`) increments one `(day, name, card)` row in `event_counts`.
`day` is the Asia/Taipei calendar day. Nothing about the sender (IP, user agent, id) is
stored. `GET /v1/admin/stats` returns the rows and needs the admin token.

Abuse limits (D3-7):

- `card` must be a known kind: a, b, c, leak, group, readme; `story-<id>` with an id from
  `packages/model` `STORY_IDS` (a test keeps the Rust copy equal); direct; `card-<kind>`;
  cfp; tickets. Anything else is 400, so a link sender cannot mint a counter per recipient.
- At most `EVENTS_MAX_ROWS_PER_DAY` (default 2000) distinct (name, card) rows per day; events
  for new combinations beyond it are dropped with 204.
- `POST /v1/events` and `POST /v1/github/revoke` accept CORS simple requests, which a browser
  sends cross-site without a preflight, so they check `Origin` themselves: present and not on
  the CORS allowlist is 403. No `Origin` passes.
- The counts can still be inflated from many networks; treat them as indicative, not KPIs.

## Community groups (D3-10)

`GET /v1/groups/{code}` stays 404 below 10 members. Above it, persona and question-type
buckets with fewer than 3 members are merged into `other` (persona) or code 0 (question
type), and the commit total is rounded to 2 significant figures, so nine accounts one person
controls cannot read the tenth member's row back out of the aggregate.

## After the event: purge, backups and WAL (D3-11)

- After `PURGE_AFTER` (2027-03-13T23:59:59+08:00) the endpoints that store event data
  answer 410 `gone`: `POST /v1/twins`, `POST /v1/groups`, `POST /v1/groups/{code}/members`
  and `POST /v1/questions`. Nothing new arrives between the deadline and the next hourly
  purge, which deletes twins, groups, members and questions. Cards and event counts are kept.
- From the same moment `/v1/meta` reports `twins`, `groups` and `questions` as `false`, so
  the web hides those features instead of meeting 410s. `cards` and `github` are unchanged.
- The promise "deleted after 3/13" has to hold for copies too. For D4's deploy docs: keep
  database backups and PITR/WAL archives for at most 7 days, so the last copy holding event
  data expires by 2027-03-21; after that, confirm no backup older than the purge remains
  (and say so in the privacy notice). Logs never contain question text, so their usual
  retention is fine.
