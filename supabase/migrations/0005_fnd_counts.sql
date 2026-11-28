-- Anonymous play counts: how many times each thing happened on each day. Nothing about who: no coach, no
-- address, no device. One row per day and event, added to by the Edge Function.
create table if not exists fnd.counts (
  day date not null default current_date,
  event text not null check (char_length(event) <= 40),
  n bigint not null default 0 check (n >= 0),
  primary key (day, event)
);

-- Row level security on with no policies, as for the rest of the schema.
alter table fnd.counts enable row level security;
