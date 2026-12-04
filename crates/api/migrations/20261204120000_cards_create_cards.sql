-- README card / link preview (B6a). Only the fields drawn on the card.
-- A deleted card keeps a tombstone (deleted_at set, content wiped) so its URLs answer 410.
create table cards (
    id                text primary key check (id ~ '^[A-Za-z0-9_-]{10,22}$'),
    card_kind         text not null check (card_kind in ('readme', 'og')),
    display_name      text check (char_length(display_name) <= 39),
    persona           text check (persona ~ '^[HL][DA][MF][IJ]$'),
    persona_basis     text not null default 'data' check (persona_basis in ('data', 'quiz')),
    celebrity_id      text check (celebrity_id ~ '^[a-z0-9-]{1,64}$'),
    verdict           text check (char_length(verdict) <= 200),
    verdict_agent     integer check (verdict_agent >= 0),
    utm_content       text check (utm_content in ('card-a', 'card-b', 'card-c', 'card-readme')),
    -- SHA-256 of the delete token; the token itself is never stored.
    delete_token_hash bytea not null unique check (octet_length(delete_token_hash) = 32),
    -- HMAC(HMAC_SECRET, github id) when the card was bound to a GitHub identity.
    owner_hmac        bytea check (octet_length(owner_hmac) = 32),
    created_at        timestamptz not null default now(),
    deleted_at        timestamptz,
    check (deleted_at is not null or persona is not null)
);

create index cards_owner_hmac_idx on cards (owner_hmac) where owner_hmac is not null;
