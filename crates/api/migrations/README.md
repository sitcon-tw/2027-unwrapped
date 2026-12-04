# Migrations

sqlx migrations for `crates/api`. Each feature adds its own files; never edit a migration that has been merged.

File names: `<YYYYMMDDHHMMSS>_<feature>_<desc>.sql`, for example `20261205093000_cards_create_cards.sql`.

- `<YYYYMMDDHHMMSS>`: UTC timestamp when the file was created.
- `<feature>`: the module that owns the table (`core`, `github`, `cards`, `twins`, `groups`, `questions`, `purge`).
- `<desc>`: short snake_case description.

Delete tokens are not a table of their own: each table that needs one has a `delete_token_hash bytea` column (SHA-256 of the token, 32 bytes, unique). The token itself is never stored.

`tests/db.rs` applies every migration to a throwaway schema when `TEST_DATABASE_URL` is set.
