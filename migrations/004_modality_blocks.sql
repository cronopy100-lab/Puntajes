create table if not exists modality_blocks (
  id text primary key,
  modality text not null,
  label text,
  event_id text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists modality_blocks_modality_idx on modality_blocks (modality, sort_order, created_at);
