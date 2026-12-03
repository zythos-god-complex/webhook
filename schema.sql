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

create table if not exists destinations (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  url         text not null,
  searches    text[],
  more_fields text[],
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists deliveries (
  id             bigserial primary key,
  destination_id uuid references destinations(id) on delete cascade,
  job_id         text,
  status         text,
  http_status    int,
  error          text,
  payload        jsonb,
  created_at     timestamptz not null default now()
);
