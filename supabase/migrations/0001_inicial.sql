-- Esquema inicial: tiendas, usuarios, productos y lotes con fecha de caducidad.

create table public.tiendas (
  id serial primary key,
  nombre text not null,
  direccion text
);

-- Un perfil por usuario. rol 'dueno' ve todas las tiendas; rol 'tienda' solo la suya.
create table public.perfiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  nombre text,
  rol text not null default 'tienda' check (rol in ('dueno', 'tienda')),
  tienda_id int references public.tiendas
);

create table public.productos (
  ean text primary key,
  nombre text not null,
  marca text,
  creado_en timestamptz not null default now()
);

create table public.lotes (
  id uuid primary key default gen_random_uuid(),
  tienda_id int not null references public.tiendas,
  ean text not null references public.productos,
  fecha_caducidad date not null,
  cantidad int not null default 1 check (cantidad > 0),
  estado text not null default 'activo' check (estado in ('activo', 'rebajado', 'retirado', 'vendido')),
  creado_por uuid references auth.users default auth.uid(),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index lotes_tienda_fecha on public.lotes (tienda_id, fecha_caducidad) where estado in ('activo', 'rebajado');

-- Teléfonos que reciben los avisos. tienda_id null = recibe los avisos de todas las tiendas.
create table public.destinatarios (
  id serial primary key,
  nombre text not null,
  telefono text not null check (telefono ~ '^[0-9]{9,15}$'),
  tienda_id int references public.tiendas,
  activo boolean not null default true
);

-- Crea el perfil automáticamente al dar de alta un usuario.
create function public.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, email) values (new.id, new.email);
  return new;
end $$;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.nuevo_usuario();

create function public.tocar_actualizado() returns trigger language plpgsql as $$
begin new.actualizado_en = now(); return new; end $$;
create trigger lotes_actualizado before update on public.lotes
  for each row execute function public.tocar_actualizado();

-- Ayudantes para los permisos.
create function public.es_dueno() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol = 'dueno')
$$;
create function public.mi_tienda() returns int
language sql stable security definer set search_path = public as $$
  select tienda_id from perfiles where id = auth.uid()
$$;

alter table public.tiendas enable row level security;
alter table public.perfiles enable row level security;
alter table public.productos enable row level security;
alter table public.lotes enable row level security;
alter table public.destinatarios enable row level security;

create policy "ver tiendas" on public.tiendas for select to authenticated using (true);
create policy "dueno gestiona tiendas" on public.tiendas for all to authenticated
  using (es_dueno()) with check (es_dueno());

create policy "ver mi perfil" on public.perfiles for select to authenticated
  using (id = auth.uid() or es_dueno());
create policy "dueno gestiona perfiles" on public.perfiles for update to authenticated
  using (es_dueno()) with check (es_dueno());

create policy "ver productos" on public.productos for select to authenticated using (true);
create policy "crear productos" on public.productos for insert to authenticated with check (true);
create policy "editar productos" on public.productos for update to authenticated using (true);

create policy "ver lotes" on public.lotes for select to authenticated
  using (es_dueno() or tienda_id = mi_tienda());
create policy "crear lotes" on public.lotes for insert to authenticated
  with check (es_dueno() or tienda_id = mi_tienda());
create policy "editar lotes" on public.lotes for update to authenticated
  using (es_dueno() or tienda_id = mi_tienda())
  with check (es_dueno() or tienda_id = mi_tienda());
create policy "borrar lotes" on public.lotes for delete to authenticated
  using (es_dueno() or tienda_id = mi_tienda());

create policy "dueno gestiona destinatarios" on public.destinatarios for all to authenticated
  using (es_dueno()) with check (es_dueno());

-- Las cuatro tiendas. Cambia los nombres desde la app (Ajustes) o aquí.
insert into public.tiendas (nombre) values ('Condis 1'), ('Condis 2'), ('Condis 3'), ('Condis 4');
