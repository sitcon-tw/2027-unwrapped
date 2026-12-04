-- Universe twins (B6b), 18+ only. Feature vector only, no raw data. Purged after the event.
create table twins (
    id                text primary key check (id ~ '^[A-Za-z0-9_-]{10,22}$'),
    vector            smallint[] not null check (cardinality(vector) = 32 and array_ndims(vector) = 1),
    city              text not null check (city ~ '^[A-Z]{3}$'),
    gift_command      integer not null check (gift_command between 0 and 65535),
    delete_token_hash bytea not null unique check (octet_length(delete_token_hash) = 32),
    created_at        timestamptz not null default now()
);

create index twins_created_at_idx on twins (created_at);
