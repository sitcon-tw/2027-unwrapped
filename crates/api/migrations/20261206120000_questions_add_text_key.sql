-- Duplicate check for the question wall: the normalized text (lowercase, letters and digits
-- only) of each question, so the same question re-sent within 10 minutes is refused.
-- NULL for rows created before this column existed.
alter table questions add column text_key text check (char_length(text_key) <= 320);

create index questions_text_key_idx on questions (text_key, created_at) where text_key is not null;
