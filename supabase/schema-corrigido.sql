-- Nando Barber Shop Barber Shop — PostgreSQL / Supabase
-- Execute este arquivo no SQL Editor de um projeto Supabase novo.

create extension if not exists "pgcrypto";

do $$ begin
  create type public.user_role as enum ('customer', 'barber', 'owner');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.appointment_status as enum ('pending', 'confirmed', 'completed', 'canceled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum ('pending', 'paid', 'refunded');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role public.user_role not null default 'customer',
  avatar_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.barbers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  specialty text not null default 'Corte masculino',
  bio text,
  rating numeric(2,1) not null default 5.0,
  slot_interval_minutes integer not null default 40 check (slot_interval_minutes between 10 and 240),
  commission_percent numeric(5,2) not null default 0 check (commission_percent between 0 and 100),
  active boolean not null default true,
  bookable boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id text primary key,
  name text not null,
  description text,
  duration_minutes integer not null check (duration_minutes between 10 and 360),
  price numeric(10,2) not null check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.working_hours (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references public.barbers(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  enabled boolean not null default true,
  unique (barber_id, weekday)
);

create table if not exists public.blocked_periods (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references public.barbers(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  check (ends_at > starts_at)
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  barber_id uuid not null references public.barbers(id) on delete restrict,
  service_id text not null references public.services(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'pending',
  payment_status public.payment_status not null default 'pending',
  total_price numeric(10,2) not null check (total_price >= 0),
  mercado_pago_payment_id text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references public.barbers(id) on delete restrict,
  barber_name text not null,
  caption text not null check (char_length(caption) between 2 and 120),
  image_url text not null,
  storage_path text not null,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists appointments_barber_starts_idx on public.appointments(barber_id, starts_at);
create index if not exists appointments_customer_idx on public.appointments(customer_id, starts_at desc);
create index if not exists appointments_status_idx on public.appointments(status, starts_at);

insert into public.services (id, name, description, duration_minutes, price)
values
  ('corte', 'Corte', 'Consulta, corte e finalização', 40, 45),
  ('barba', 'Barba', 'Toalha quente, desenho e acabamento', 30, 35),
  ('combo', 'Corte + barba', 'Experiência completa Nando Barber Shop', 70, 70),
  ('pezinho', 'Acabamento', 'Contorno, pezinho e navalha', 20, 25)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  duration_minutes = excluded.duration_minutes,
  price = excluded.price;

-- Todo novo cadastro começa como cliente.
-- Papéis de barbeiro e proprietário só podem ser atribuídos pelo servidor.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Cliente'
    ),
    'customer'::public.user_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid() and active = true;
$$;

create or replace function public.current_barber_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.id
  from public.barbers b
  join public.profiles p on p.id = b.profile_id
  where b.profile_id = auth.uid() and b.active = true and p.active = true;
$$;

alter table public.profiles enable row level security;
alter table public.barbers enable row level security;
alter table public.services enable row level security;
alter table public.working_hours enable row level security;
alter table public.blocked_periods enable row level security;
alter table public.appointments enable row level security;
alter table public.gallery_items enable row level security;

drop policy if exists "profiles read own or owner" on public.profiles;
create policy "profiles read own or owner" on public.profiles for select
using (id = auth.uid() or public.current_user_role() = 'owner');

drop policy if exists "profiles update own or owner" on public.profiles;
create policy "profiles update own or owner" on public.profiles for update to authenticated
using (id = auth.uid() or public.current_user_role() = 'owner')
with check (id = auth.uid() or public.current_user_role() = 'owner');

-- Mesmo com a política acima, clientes autenticados só podem alterar
-- os campos editáveis do perfil. role e active ficam restritos ao servidor.
revoke update on table public.profiles from anon, authenticated;
grant update (full_name, phone, avatar_url) on table public.profiles to authenticated;

drop policy if exists "public read active barbers" on public.barbers;
create policy "public read active barbers" on public.barbers for select using (active = true or public.current_user_role() = 'owner');

drop policy if exists "owner manages barbers" on public.barbers;
create policy "owner manages barbers" on public.barbers for all
using (public.current_user_role() = 'owner') with check (public.current_user_role() = 'owner');

drop policy if exists "public read active services" on public.services;
create policy "public read active services" on public.services for select using (active = true or public.current_user_role() = 'owner');

drop policy if exists "owner manages services" on public.services;
create policy "owner manages services" on public.services for all
using (public.current_user_role() = 'owner') with check (public.current_user_role() = 'owner');

drop policy if exists "public read working hours" on public.working_hours;
create policy "public read working hours" on public.working_hours for select using (true);

drop policy if exists "team manages working hours" on public.working_hours;
create policy "team manages working hours" on public.working_hours for all
using (barber_id = public.current_barber_id() or public.current_user_role() = 'owner')
with check (barber_id = public.current_barber_id() or public.current_user_role() = 'owner');

drop policy if exists "team reads blocked periods" on public.blocked_periods;
create policy "team reads blocked periods" on public.blocked_periods for select
using (barber_id = public.current_barber_id() or public.current_user_role() = 'owner');

drop policy if exists "team manages blocked periods" on public.blocked_periods;
create policy "team manages blocked periods" on public.blocked_periods for all
using (barber_id = public.current_barber_id() or public.current_user_role() = 'owner')
with check (barber_id = public.current_barber_id() or public.current_user_role() = 'owner');

drop policy if exists "customers read own appointments" on public.appointments;
create policy "customers read own appointments" on public.appointments for select
using (
  customer_id = auth.uid()
  or barber_id = public.current_barber_id()
  or public.current_user_role() = 'owner'
);

drop policy if exists "team updates assigned appointments" on public.appointments;
create policy "team updates assigned appointments" on public.appointments for update
using (barber_id = public.current_barber_id() or public.current_user_role() = 'owner')
with check (barber_id = public.current_barber_id() or public.current_user_role() = 'owner');

drop policy if exists "public reads visible gallery" on public.gallery_items;
create policy "public reads visible gallery" on public.gallery_items for select
using (visible = true or barber_id = public.current_barber_id() or public.current_user_role() = 'owner');

drop policy if exists "barbers publish own gallery" on public.gallery_items;
create policy "barbers publish own gallery" on public.gallery_items for insert
with check (
  (public.current_user_role() = 'barber' and barber_id = public.current_barber_id())
  or public.current_user_role() = 'owner'
);

drop policy if exists "barbers update own gallery" on public.gallery_items;
create policy "barbers update own gallery" on public.gallery_items for update
using (barber_id = public.current_barber_id() or public.current_user_role() = 'owner')
with check (barber_id = public.current_barber_id() or public.current_user_role() = 'owner');

drop policy if exists "barbers delete own gallery" on public.gallery_items;
create policy "barbers delete own gallery" on public.gallery_items for delete
using (barber_id = public.current_barber_id() or public.current_user_role() = 'owner');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public reads gallery images" on storage.objects;
create policy "public reads gallery images" on storage.objects for select
using (bucket_id = 'gallery');

drop policy if exists "barbers upload gallery images" on storage.objects;
create policy "barbers upload gallery images" on storage.objects for insert to authenticated
with check (
  bucket_id = 'gallery'
  and public.current_user_role() in ('barber', 'owner')
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "barbers delete gallery images" on storage.objects;
create policy "barbers delete gallery images" on storage.objects for delete to authenticated
using (
  bucket_id = 'gallery'
  and public.current_user_role() in ('barber', 'owner')
  and ((storage.foldername(name))[1] = auth.uid()::text or public.current_user_role() = 'owner')
);

-- O endpoint seguro do servidor cria agendamentos públicos usando a service role.
-- Não concedemos INSERT anônimo direto para reduzir spam e impedir alteração de preço.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'appointments'
  ) then
    alter publication supabase_realtime add table public.appointments;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gallery_items'
  ) then
    alter publication supabase_realtime add table public.gallery_items;
  end if;
end $$;

create extension if not exists btree_gist;

alter table public.appointments
drop constraint if exists appointments_no_time_overlap;

alter table public.appointments
add constraint appointments_no_time_overlap
exclude using gist (
  barber_id with =,
  tstzrange(starts_at, ends_at, '[)') with &&
)
where (status in ('pending', 'confirmed'));
