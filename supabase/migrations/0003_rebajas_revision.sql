-- Rebajas sugeridas y revisión diaria de estantería.

-- Ajustes generales (una sola fila). El dueño los cambia desde la app.
create table if not exists public.ajustes (
  id int primary key default 1 check (id = 1),
  dias_aviso int not null default 3 check (dias_aviso between 1 and 30),
  descuento_pronto int not null default 30 check (descuento_pronto between 0 and 90),
  descuento_ultimo_dia int not null default 50 check (descuento_ultimo_dia between 0 and 90)
);
insert into public.ajustes (id) values (1) on conflict (id) do nothing;
alter table public.ajustes enable row level security;
create policy "ver ajustes" on public.ajustes for select to authenticated using (puede_usar());
create policy "dueno cambia ajustes" on public.ajustes for update to authenticated
  using (es_dueno()) with check (es_dueno());

-- Descuento aplicado al rebajar un producto.
alter table public.lotes add column if not exists descuento int check (descuento between 0 and 90);

-- Una revisión por tienda y día, con quién la hizo.
create table if not exists public.revisiones (
  id serial primary key,
  tienda_id int not null references public.tiendas,
  fecha date not null,
  usuario_id uuid not null references auth.users default auth.uid(),
  usuario_email text,
  productos_revisados int not null default 0,
  hecha_en timestamptz not null default now(),
  unique (tienda_id, fecha)
);
alter table public.revisiones enable row level security;
create policy "ver revisiones" on public.revisiones for select to authenticated using (puede_usar());
create policy "hacer revision" on public.revisiones for insert to authenticated
  with check (puede_usar() and usuario_id = auth.uid());
