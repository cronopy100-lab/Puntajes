create table if not exists graphic_settings (
  event_id text primary key,
  title text,
  round_name text,
  accent text,
  background text,
  ink text,
  layout text,
  aspect text,
  updated_at timestamptz not null default now()
);

create table if not exists rider_media (
  championship_id text not null default 'default',
  contest_key text not null,
  rider_key text not null,
  photo_data text,
  brand_id text,
  logo_data text,
  updated_at timestamptz not null default now(),
  primary key (championship_id, contest_key, rider_key)
);
