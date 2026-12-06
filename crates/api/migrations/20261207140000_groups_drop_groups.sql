-- Community cards (groups) are gone. Their data was only ever the hashed membership of a few
-- aggregates, and the purge would have deleted it after the event anyway.
drop table if exists group_members;
drop table if exists groups;
