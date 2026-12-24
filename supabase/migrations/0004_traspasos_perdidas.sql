-- Pasar productos entre tiendas y dinero perdido por productos tirados.

-- Precio de coste opcional, para calcular lo que se pierde al tirar un producto.
alter table public.productos add column if not exists precio_coste numeric(10, 2) check (precio_coste >= 0);

-- Momento en que se retiró (tiró) un lote.
alter table public.lotes add column if not exists retirado_en timestamptz;
create or replace function public.marcar_retirado() returns trigger language plpgsql as $$
begin
  if new.estado = 'retirado' and old.estado is distinct from 'retirado' then
    new.retirado_en = now();
  end if;
  return new;
end $$;
drop trigger if exists lotes_retirado on public.lotes;
create trigger lotes_retirado before update on public.lotes
  for each row execute function public.marcar_retirado();

-- Traspasos: las unidades salen de la tienda de origen al enviarlas y entran en la de destino
-- cuando allí marcan "Recibido".
create table if not exists public.traspasos (
  id serial primary key,
  ean text not null references public.productos,
  fecha_caducidad date not null,
  cantidad int not null check (cantidad > 0),
  tienda_origen int not null references public.tiendas,
  tienda_destino int not null references public.tiendas,
  lote_origen uuid references public.lotes on delete set null,
  estado text not null default 'enviado' check (estado in ('enviado', 'recibido')),
  enviado_por text,
  enviado_en timestamptz not null default now(),
  recibido_en timestamptz,
  check (tienda_origen <> tienda_destino)
);
alter table public.traspasos enable row level security;
create policy "ver traspasos" on public.traspasos for select to authenticated using (puede_usar());

-- Confirmar en la tienda de destino que han llegado: se añaden a su lista.
create or replace function public.recibir_traspaso(p_traspaso int)
returns void language plpgsql security definer set search_path = public as $$
declare
  t traspasos;
  existente uuid;
begin
  if not puede_usar() then raise exception 'Sin permiso'; end if;
  select * into t from traspasos where id = p_traspaso and estado = 'enviado' for update;
  if not found then raise exception 'Este traspaso ya se recibió'; end if;

  select id into existente from lotes
    where tienda_id = t.tienda_destino and ean = t.ean and fecha_caducidad = t.fecha_caducidad
      and estado = 'activo' limit 1;
  if existente is not null then
    update lotes set cantidad = cantidad + t.cantidad where id = existente;
  else
    insert into lotes (tienda_id, ean, fecha_caducidad, cantidad, creado_por)
    values (t.tienda_destino, t.ean, t.fecha_caducidad, t.cantidad, auth.uid());
  end if;
  update traspasos set estado = 'recibido', recibido_en = now() where id = t.id;
end $$;


-- Estado propio para lo que sale entero hacia otra tienda (para no contarlo como vendido).
alter table public.lotes drop constraint if exists lotes_estado_check;
alter table public.lotes add constraint lotes_estado_check
  check (estado in ('activo', 'rebajado', 'retirado', 'vendido', 'traspasado'));
create or replace function public.enviar_traspaso(p_lote uuid, p_destino int, p_cantidad int)
returns int language plpgsql security definer set search_path = public as $$
declare
  l lotes;
  nuevo_id int;
begin
  if not puede_usar() then raise exception 'Sin permiso'; end if;
  select * into l from lotes where id = p_lote and estado in ('activo', 'rebajado') for update;
  if not found then raise exception 'Producto no encontrado'; end if;
  if p_cantidad < 1 or p_cantidad > l.cantidad then raise exception 'Cantidad no válida'; end if;
  if p_destino = l.tienda_id then raise exception 'Elige otra tienda'; end if;

  if p_cantidad = l.cantidad then
    update lotes set estado = 'traspasado' where id = l.id;
  else
    update lotes set cantidad = cantidad - p_cantidad where id = l.id;
  end if;

  insert into traspasos (ean, fecha_caducidad, cantidad, tienda_origen, tienda_destino, lote_origen, enviado_por)
  values (l.ean, l.fecha_caducidad, p_cantidad, l.tienda_id, p_destino, l.id,
          (select email from perfiles where id = auth.uid()))
  returning id into nuevo_id;
  return nuevo_id;
end $$;

revoke execute on function public.enviar_traspaso(uuid, int, int) from public, anon;
revoke execute on function public.recibir_traspaso(int) from public, anon;
grant execute on function public.enviar_traspaso(uuid, int, int) to authenticated;
grant execute on function public.recibir_traspaso(int) to authenticated;
