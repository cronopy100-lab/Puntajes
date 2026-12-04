create table if not exists app_users (
  id text primary key,
  username text not null unique,
  password_hash text not null,
  role text not null check (role in ('admin', 'user')),
  created_at timestamptz not null default now()
);

create table if not exists app_sessions (
  token_hash text primary key,
  user_id text not null references app_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists app_sessions_user_idx on app_sessions (user_id);
create index if not exists app_sessions_expires_idx on app_sessions (expires_at);
