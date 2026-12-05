-- Allow the campaign events added to the contract (landing, cta_click). Without this the
-- counter answered 500 for them (D3-1).
alter table event_counts drop constraint event_counts_name_check;
alter table event_counts add constraint event_counts_name_check
    check (name in ('share_click', 'card_download', 'landing', 'cta_click'));
