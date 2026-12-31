create table if not exists pd.webpush_keys(
  singleton boolean primary key default true check(singleton),
  public_key text not null,
  private_key text not null
);
create table if not exists pd.webpush_clients(
  endpoint text primary key,
  token text not null references pd.sessions(token) on delete cascade,
  keys jsonb not null
);
create index if not exists push_device_token on pd.webpush_clients(token);
create table if not exists pd.webpush_jobs(
  endpoint text references pd.webpush_clients(endpoint) on delete cascade,
  notice int references pd.notifications(id) on delete cascade,
  attempts int not null default 0,
  due timestamptz not null default now(),
  primary key(endpoint,notice)
);
alter table pd.webpush_keys enable row level security;
alter table pd.webpush_clients enable row level security;
alter table pd.webpush_jobs enable row level security;
create or replace function pd.enqueue_push() returns trigger language plpgsql set search_path=pd,pg_catalog as $$
begin
 insert into webpush_jobs(endpoint,notice)
 select c.endpoint,new.id from webpush_clients c join sessions s on c.token=s.token
 where s.owner=new.recipient and s.expires>now();
 return new;
end $$;
create or replace trigger queue_push after insert on pd.notifications for each row execute function pd.enqueue_push();
