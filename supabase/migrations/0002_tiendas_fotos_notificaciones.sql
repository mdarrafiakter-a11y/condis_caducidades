-- Cambios de la versión 2:
--  * Nombres reales de las cuatro tiendas.
--  * Cualquier empleado puede trabajar en cualquier tienda (la elige arriba en la app).
--    Los usuarios nuevos quedan "pendientes" hasta que el dueño los aprueba en Ajustes.
--  * Foto de cada producto (se guarda en Storage y se comparte entre las cuatro tiendas).
--  * Suscripciones para las notificaciones en el móvil.

update public.tiendas set nombre = 'Condis La Granada' where id = 1;
update public.tiendas set nombre = 'Condis El Pla' where id = 2;
update public.tiendas set nombre = 'Condis Vilafranca' where id = 3;
update public.tiendas set nombre = 'Condis Gasolinera' where id = 4;

-- Permisos: quitar los de la versión 1, que dependían de la tienda de cada usuario.
drop policy if exists "ver lotes" on public.lotes;
drop policy if exists "crear lotes" on public.lotes;
drop policy if exists "editar lotes" on public.lotes;
drop policy if exists "borrar lotes" on public.lotes;
drop policy if exists "ver productos" on public.productos;
drop policy if exists "crear productos" on public.productos;
drop policy if exists "editar productos" on public.productos;
drop policy if exists "ver tiendas" on public.tiendas;
drop function if exists public.mi_tienda();

alter table public.perfiles drop constraint if exists perfiles_rol_check;
update public.perfiles set rol = 'empleado' where rol = 'tienda';
alter table public.perfiles alter column rol set default 'pendiente';
alter table public.perfiles add constraint perfiles_rol_check check (rol in ('dueno', 'empleado', 'pendiente'));
alter table public.perfiles drop column if exists tienda_id;

-- true si el usuario es el dueño o un empleado aprobado.
create or replace function public.puede_usar() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol in ('dueno', 'empleado'))
$$;

create policy "ver tiendas" on public.tiendas for select to authenticated using (puede_usar());

alter table public.productos add column if not exists foto_url text;
create policy "ver productos" on public.productos for select to authenticated using (puede_usar());
create policy "crear productos" on public.productos for insert to authenticated with check (puede_usar());
create policy "editar productos" on public.productos for update to authenticated using (puede_usar());

create policy "ver lotes" on public.lotes for select to authenticated using (puede_usar());
create policy "crear lotes" on public.lotes for insert to authenticated with check (puede_usar());
create policy "editar lotes" on public.lotes for update to authenticated using (puede_usar()) with check (puede_usar());
create policy "borrar lotes" on public.lotes for delete to authenticated using (puede_usar());

-- Fotos de productos: lectura pública (para mostrarlas), subida solo para usuarios aprobados.
insert into storage.buckets (id, name, public) values ('productos', 'productos', true)
  on conflict (id) do nothing;
create policy "subir fotos de productos" on storage.objects for insert to authenticated
  with check (bucket_id = 'productos' and public.puede_usar());
create policy "cambiar fotos de productos" on storage.objects for update to authenticated
  using (bucket_id = 'productos' and public.puede_usar());

-- Notificaciones en el móvil (Web Push). Cada móvil se suscribe a la tienda elegida.
create table if not exists public.suscripciones_push (
  id serial primary key,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  tienda_id int not null references public.tiendas,
  usuario_id uuid not null references auth.users on delete cascade default auth.uid(),
  creado_en timestamptz not null default now()
);
alter table public.suscripciones_push enable row level security;
create policy "ver mis suscripciones" on public.suscripciones_push for select to authenticated
  using (usuario_id = auth.uid());
create policy "crear mis suscripciones" on public.suscripciones_push for insert to authenticated
  with check (usuario_id = auth.uid() and puede_usar());
create policy "cambiar mis suscripciones" on public.suscripciones_push for update to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
create policy "borrar mis suscripciones" on public.suscripciones_push for delete to authenticated
  using (usuario_id = auth.uid());
