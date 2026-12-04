-- Community cards (B6b). Members are identified only by HMAC(github id). Purged after the event.
create table groups (
    code         text primary key check (code ~ '^[a-z]+-[a-z]+-[0-9]{2}$'),
    name         text not null check (char_length(name) between 1 and 40),
    creator_hmac bytea not null check (octet_length(creator_hmac) = 32),
    created_at   timestamptz not null default now()
);

-- "At most 3 groups per identity per day".
create index groups_creator_created_idx on groups (creator_hmac, created_at);

create table group_members (
    group_code        text not null references groups (code) on delete cascade,
    member_hmac       bytea not null check (octet_length(member_hmac) = 32),
    persona           text not null check (persona ~ '^[HL][DA][MF][IJ]$'),
    commits           integer not null check (commits between 0 and 1000000),
    top_question_type integer check (top_question_type between 0 and 65535),
    -- Lets a member leave without GitHub; returned once on first join.
    delete_token_hash bytea not null unique check (octet_length(delete_token_hash) = 32),
    joined_at         timestamptz not null default now(),
    updated_at        timestamptz not null default now(),
    primary key (group_code, member_hmac)
);
