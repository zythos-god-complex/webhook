create table if not exists jobs (
  id           text primary key,
  search       text,
  title        text,
  company      text,
  location     text,
  url          text,
  date_posted  text,
  received_at  timestamptz default now(),
  raw          jsonb
);

create index if not exists jobs_received_at_idx on jobs (received_at desc);
create index if not exists jobs_search_idx on jobs (search);
