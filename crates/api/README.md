# unwrapped-api

Optional backend for SITCON 2027 Unwrapped (axum + sqlx + Postgres 17). The contract is
`docs/contracts/openapi.yaml`; `tests/openapi_contract.rs` fails when the served API drifts
from it.

Always run cargo through `scripts/cargo.sh` (see `docs/impl/README.md` §2).

## Running the tests locally

The library tests (`src/**/tests.rs`) use `#[sqlx::test]`: each test gets its own throwaway
database, created through `DATABASE_URL`, so they need a running Postgres. CI provides one.
Locally:

```sh
DB_PORT=54873 docker compose up -d db        # any free host port
export DATABASE_URL=postgres://unwrapped:unwrapped@localhost:54873/unwrapped
export TEST_DATABASE_URL=$DATABASE_URL       # tests/db.rs; it skips when unset
scripts/cargo.sh fmt --check
scripts/cargo.sh clippy --all-targets -- -D warnings
scripts/cargo.sh test -p unwrapped-api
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
- Deleting (delete token, or `Authorization: GitHub` when the card was bound on create) wipes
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
- **Queue cap.** While `QUESTIONS_PENDING_MAX` questions (default 300) wait for moderation,
  new submissions get 429 `rate-limited` with `Retry-After: 60`: "The question queue is busy.
  Please try again in a minute." Approving or rejecting frees slots.

Both `detail` texts are meant to be shown to the user as is. There is no per-submitter cap:
submitting needs no credential, so two submissions cannot be linked to one person.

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

## First-party event counter

`POST /v1/events` (`{name, card}`) increments one `(day, name, card)` row in `event_counts`.
`day` is the Asia/Taipei calendar day. Nothing about the sender (IP, user agent, id) is
stored. `GET /v1/admin/stats` returns the rows and needs the admin token.
