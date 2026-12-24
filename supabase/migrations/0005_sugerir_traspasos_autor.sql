-- Sugerir pasar productos a otra tienda y guardar quién puso cada producto.

-- Si quedan al menos unidades_traspaso unidades y faltan como mucho dias_traspaso días
-- (pero aún no toca rebajar), la app sugiere pasarlo a otra tienda.
alter table public.ajustes add column if not exists dias_traspaso int not null default 6 check (dias_traspaso between 1 and 60);
alter table public.ajustes add column if not exists unidades_traspaso int not null default 5 check (unidades_traspaso between 1 and 1000);

-- Quién puso cada producto (se rellena solo con el usuario que lo guarda).
alter table public.lotes add column if not exists creado_por_email text;
create or replace function public.poner_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.creado_por_email is null then
    new.creado_por_email = (select email from perfiles where id = coalesce(new.creado_por, auth.uid()));
  end if;
  return new;
end $$;
drop trigger if exists lotes_autor on public.lotes;
create trigger lotes_autor before insert on public.lotes
  for each row execute function public.poner_autor();
update public.lotes l set creado_por_email = p.email
  from public.perfiles p where l.creado_por = p.id and l.creado_por_email is null;
