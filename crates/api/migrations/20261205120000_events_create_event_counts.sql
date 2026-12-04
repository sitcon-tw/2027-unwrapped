-- First-party counter for share clicks and card downloads (replaces GTM on data pages).
-- Only (day, name, card) -> count: no IP, user agent, id or timestamp finer than a day.
-- `day` is the Asia/Taipei calendar day. `card` is '' when the client sent none.
create table event_counts (
    day   date   not null,
    name  text   not null check (name in ('share_click', 'card_download')),
    card  text   not null check (card = '' or card ~ '^[a-z0-9-]{1,40}$'),
    count bigint not null default 0 check (count >= 0),
    primary key (day, name, card)
);
