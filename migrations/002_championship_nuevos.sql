create table if not exists championship_settings (
  id text primary key,
  round_count int,
  updated_at timestamptz not null default now()
);

alter table event_settings add column if not exists round_number int;

create table if not exists new_riders (
  championship_id text not null default 'default',
  contest_key text not null,
  rider_key text not null,
  display_name text,
  is_new boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (championship_id, contest_key, rider_key)
);

insert into championship_settings (id, round_count)
  values ('default', null)
  on conflict (id) do nothing;
