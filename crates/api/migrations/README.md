# Migrations

sqlx migrations for `crates/api`. Each feature adds its own files; never edit a migration that has been merged.

File names: `<YYYYMMDDHHMMSS>_<feature>_<desc>.sql`, for example `20261205093000_cards_create_cards.sql`.

- `<YYYYMMDDHHMMSS>`: UTC timestamp when the file was created.
- `<feature>`: the module that owns the table (`core`, `github`, `cards`, `twins`, `groups`, `questions`, `purge`).
- `<desc>`: short snake_case description.
