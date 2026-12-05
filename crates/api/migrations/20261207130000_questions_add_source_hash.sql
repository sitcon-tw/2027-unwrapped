-- D3-2: per-source cap on pending questions. `source_hash` is
-- HMAC(HMAC_SECRET, Taipei day + client key), where the client key is the IP (IPv6 /64).
-- It is kept only while a question is pending: approve and reject clear it, purge deletes the row.
alter table questions add column source_hash bytea check (octet_length(source_hash) = 32);
alter table questions add constraint questions_source_hash_only_pending
    check (source_hash is null or status = 'pending');

create index questions_pending_source_idx on questions (source_hash) where status = 'pending';
