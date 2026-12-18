# Caducidades

App para controlar las fechas de caducidad de las cuatro tiendas. Los trabajadores escanean cada
producto que entra, ponen la fecha de caducidad y la app avisa por WhatsApp antes de que caduque.

## Qué hace

- **Añadir:** escanear el código de barras con la cámara (o escribirlo), poner la fecha de caducidad
  y las unidades. Si el producto es nuevo, intenta rellenar el nombre solo (Open Food Facts).
- **Caducidades:** lista ordenada por fecha, separada en caducados, caducan hoy, próximos 3 días y
  más adelante. Cada producto se marca como rebajado, retirado o vendido.
- **Ajustes (solo dueño):** nombres de las tiendas, teléfonos que reciben los avisos y a qué tienda
  pertenece cada usuario.
- **Avisos por WhatsApp:** cada mañana, un mensaje por tienda con lo que caduca en los próximos 3 días.

Cada tienda solo ve sus productos. El dueño ve las cuatro.

## Puesta en marcha

### 1. Base de datos (Supabase, gratis)

1. Crea una cuenta y un proyecto en https://supabase.com (región Europa).
2. En **SQL Editor**, pega y ejecuta `supabase/migrations/0001_inicial.sql`.
3. En **Authentication → Users → Add user**, crea:
   - un usuario para el dueño (por ejemplo `papa@…`)
   - un usuario por tienda (por ejemplo `condis1@…`, `condis2@…`), marcando "Auto confirm user".
4. Convierte al dueño en administrador, en el SQL Editor:
   ```sql
   update perfiles set rol = 'dueno' where email = 'papa@…';
   ```
   El resto (tienda de cada usuario, nombres de tiendas) se hace desde la app, en **Ajustes**.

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

Sin `WHATSAPP_TOKEN` la función funciona en modo prueba: no envía nada y devuelve los mensajes que
habría enviado.

## Desarrollo

```sh
cp .env.example .env   # y rellena las claves
npm install
npm run dev
```
