-- Purge job bookkeeping (B6b); `/v1/meta` reports the latest finished run as purge_last_run.
create table purge_runs (
    id          bigint generated always as identity primary key,
    started_at  timestamptz not null default now(),
    finished_at timestamptz
);
