-- Los proyectos nuevos de Supabase no dan permisos de la API sobre las tablas creadas con SQL.
-- Se los damos a los usuarios que han iniciado sesión; las políticas RLS siguen decidiendo qué ve cada uno.
-- Los visitantes sin sesión (anon) no reciben ningún permiso.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
