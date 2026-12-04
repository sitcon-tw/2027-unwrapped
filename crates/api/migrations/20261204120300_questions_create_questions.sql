-- Question wall (B6b). Untrusted user text; moderated before it is shown. Purged after the event.
create table questions (
    id                text primary key check (id ~ '^[A-Za-z0-9_-]{10,22}$'),
    text              text not null check (char_length(text) between 1 and 320),
    source            text not null check (source in ('story', 'quiz')),
    status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    delete_token_hash bytea not null unique check (octet_length(delete_token_hash) = 32),
    created_at        timestamptz not null default now(),
    approved_at       timestamptz,
    check ((status = 'approved') = (approved_at is not null))
);

-- Moderation queue (oldest first) and the wall (newest approved first).
create index questions_status_created_idx on questions (status, created_at, id);
create index questions_approved_idx on questions (approved_at desc, id desc) where status = 'approved';
