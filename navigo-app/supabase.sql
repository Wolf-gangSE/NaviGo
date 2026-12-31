create table alerts(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tipo text not null check (tipo in ('acidente','transito','obra','buraco','perigo','policia','parado','radar','lombada')),
  lat float8 not null check (lat between -90 and 90), lon float8 not null check (lon between -180 and 180), created_at timestamptz not null default now());
alter table alerts enable row level security;
create policy ler on alerts for select using (true);
create policy criar on alerts for insert to authenticated with check (user_id = auth.uid());
revoke select, insert on alerts from anon, authenticated;
grant select (id,tipo,lat,lon,created_at) on alerts to anon, authenticated;
grant insert (tipo,lat,lon) on alerts to authenticated;

create table favorites(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, lat float8 not null, lon float8 not null, created_at timestamptz not null default now());
create table trips(like favorites including all, distance int);
alter table trips add foreign key (user_id) references auth.users on delete cascade;
alter table favorites enable row level security;
alter table trips enable row level security;
create policy dono on favorites for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy dono on trips for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on favorites, trips to authenticated;
