-- Varias fechas (eventos Race Result) por bloque de modalidad.
create table if not exists modality_block_events (
  block_id text not null,
  event_id text not null,
  label text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  primary key (block_id, event_id)
);

create index if not exists modality_block_events_block_idx
  on modality_block_events (block_id, sort_order, created_at);

-- Backfill: cada bloque existente aporta su evento actual.
insert into modality_block_events (block_id, event_id, label, sort_order, created_at)
select id, event_id, null, sort_order, created_at
from modality_blocks
on conflict (block_id, event_id) do nothing;

-- Identidad de piloto y categoría para sumar entre fechas.
alter table score_overlay add column if not exists display_name text;
alter table score_overlay add column if not exists contest_key text;
