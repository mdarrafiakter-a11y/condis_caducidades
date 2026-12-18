-- Ejecuta esto UNA vez en el SQL Editor de Supabase, después de desplegar la función
-- avisos-caducidad. Cambia TU_PROYECTO y TU_SERVICE_ROLE_KEY por los de tu proyecto
-- (Project Settings > API).
--
-- Envía los avisos cada día a las 7:00 UTC (8:00 en invierno y 9:00 en verano en España).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'avisos-caducidad-diarios',
  '0 7 * * *',
  $$
  select net.http_post(
    url := 'https://TU_PROYECTO.supabase.co/functions/v1/avisos-caducidad',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer TU_SERVICE_ROLE_KEY'
    ),
    body := '{}'::jsonb
  );
  $$
);
