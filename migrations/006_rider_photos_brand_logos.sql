-- Foto por piloto (una vez por campeonato) y logo por marca de moto.
create table if not exists rider_photos (
  championship_id text not null default 'default',
  rider_key text not null,
  photo_data text,
  brand_id text,
  updated_at timestamptz not null default now(),
  primary key (championship_id, rider_key)
);

create table if not exists brand_logos (
  championship_id text not null default 'default',
  brand_id text not null,
  logo_data text not null,
  updated_at timestamptz not null default now(),
  primary key (championship_id, brand_id)
);
