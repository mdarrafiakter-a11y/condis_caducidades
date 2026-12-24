# Caducidades

App para controlar las fechas de caducidad de las cuatro tiendas. Los trabajadores escanean cada
producto que entra, ponen la fecha de caducidad y la app avisa por WhatsApp antes de que caduque.

## Qué hace

- **Elegir tienda:** al abrir la app se elige la tienda (La Granada, El Pla, Vilafranca o Gasolinera).
  El móvil la recuerda y se cambia tocando el nombre arriba.
- **Inicio:** calendario del mes con los productos que caducan cada día, resumen de caducados, de los
  que caducan hoy y de los próximos días, y la **revisión diaria** de estantería (queda apuntado quién
  la hizo y a qué hora).
- **Escanear:** se escanea el código de barras y aparecen la **foto y el nombre** del producto para
  confirmar que es el correcto. Si es un producto nuevo, se hace una foto y se escribe el nombre una
  sola vez: las cuatro tiendas lo reconocerán después. Luego se pone la fecha y las unidades.
- **Productos:** todos los productos de la tienda con cada fecha y sus unidades.
- **Rebajas sugeridas:** cuando un producto está a punto de caducar, la app propone el descuento
  (por defecto 30 % a 3 días y 50 % el último día; se cambia en Ajustes).
- **Pasar a otra tienda:** se envían unidades a otra tienda, que las ve en su Inicio y marca
  "Recibido" cuando llegan.
- **Pérdidas (dueño):** resumen mensual por tienda de lo que se ha tirado y cuánto cuesta. El precio
  de coste de cada producto es opcional y se puede ir poniendo poco a poco.
- **Avisos:** cada mañana, por WhatsApp y como notificación en el móvil (🔔 arriba para activarla).
- **Ajustes (dueño):** aprobar usuarios nuevos, días de aviso, porcentajes de rebaja, teléfonos de
  WhatsApp y nombres de las tiendas.

## Versión de prueba

`npm run build:demo` genera en `dist-demo/` una versión con datos de ejemplo que no necesita
Supabase. Los cambios solo se guardan en ese navegador.

## Puesta en marcha

### 1. Base de datos (Supabase, gratis)

1. Crea una cuenta y un proyecto en https://supabase.com (región Europa).
2. En **SQL Editor**, ejecuta en orden los archivos de `supabase/migrations/` (0001, 0002, 0003 y
   0004). Si ya ejecutaste el 0001 antes, ejecuta solo los siguientes.
3. En **Authentication → Sign In / Providers**, desactiva "Allow new users to sign up" para que nadie
   de fuera pueda crearse una cuenta.
4. En **Authentication → Users → Add user**, crea un usuario para tu padre y uno para cada trabajador
   (o uno compartido por tienda), marcando "Auto confirm user".
5. Convierte a tu padre en dueño, en el SQL Editor:
   ```sql
   update perfiles set rol = 'dueno' where email = 'papa@…';
   ```
   Los demás usuarios entran como "pendientes": tu padre los aprueba desde la app, en **Ajustes**.

### 2. Publicar la app (Vercel, gratis)

1. Entra en https://vercel.com con tu GitHub e importa este repositorio.
2. Añade dos variables de entorno (están en Supabase, **Project Settings → API**):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Pulsa Deploy. En cada móvil, abre la dirección que te da Vercel y elige
   **"Añadir a pantalla de inicio"** para instalarla como una app.

### 3. Avisos por WhatsApp

1. Crea una cuenta de WhatsApp Business Platform en https://developers.facebook.com
   (app de tipo Business → producto WhatsApp). Necesitas un número de teléfono que no esté
   usando ya WhatsApp.
2. Crea una plantilla de mensaje de categoría **Utilidad**, idioma **Español**, llamada
   `aviso_caducidad`, con este texto:
   > ⚠️ Caducidades en {{1}}: {{2}}. Revisa la app para retirar o rebajar los productos.
3. Cuando Meta la apruebe, guarda las claves y despliega la función (con la
   [CLI de Supabase](https://supabase.com/docs/guides/cli)):
   ```sh
   supabase link --project-ref TU_PROYECTO
   supabase secrets set WHATSAPP_TOKEN=... WHATSAPP_PHONE_NUMBER_ID=...
   supabase functions deploy avisos-caducidad
   ```
4. Ejecuta `supabase/programar_avisos.sql` en el SQL Editor (cambiando antes tu proyecto y tu
   clave) para que se envíe cada mañana.
5. Añade los teléfonos en la app, en **Ajustes → Avisos por WhatsApp**.

### 4. Notificaciones en el móvil

1. Genera las claves una vez: `npx web-push generate-vapid-keys`.
2. En Vercel añade `VITE_VAPID_PUBLIC_KEY` con la clave pública y vuelve a desplegar.
3. En Supabase: `supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:tu@correo`
   y vuelve a desplegar la función `avisos-caducidad`.
4. En cada móvil, abre la app y toca 🔔. En iPhone primero hay que añadirla a la pantalla de inicio
   (iOS 16.4 o posterior).

Sin `WHATSAPP_TOKEN` la función funciona en modo prueba: no envía nada y devuelve los mensajes que
habría enviado.

## Desarrollo

```sh
cp .env.example .env   # y rellena las claves
npm install
npm run dev
```
