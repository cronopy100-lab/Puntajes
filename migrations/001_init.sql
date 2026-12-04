create table if not exists event_settings (
  event_id text primary key,
  points_field text,
  event_name text,
  updated_at timestamptz not null default now()
);

create table if not exists score_overlay (
  event_id text not null,
  contest_id text not null,
  bib text not null,
  participant_id text,
  points numeric,
  write_status text not null default 'overlay',
  updated_at timestamptz not null default now(),
  primary key (event_id, contest_id, bib)
);

create index if not exists score_overlay_event_idx on score_overlay (event_id, contest_id);
