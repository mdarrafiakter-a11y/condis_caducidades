// Envía por WhatsApp, a cada destinatario, los productos que caducan pronto en sus tiendas.
// Se ejecuta una vez al día (ver supabase/programar_avisos.sql).
//
// Variables de entorno (supabase secrets set ...):
//   WHATSAPP_TOKEN            token permanente de la app de Meta
//   WHATSAPP_PHONE_NUMBER_ID  id del número de WhatsApp Business que envía
//   WHATSAPP_TEMPLATE         nombre de la plantilla aprobada (por defecto aviso_caducidad)
//   WHATSAPP_LANG             idioma de la plantilla (por defecto es)
//   GRAPH_API_VERSION         versión de la API de Meta (por defecto v23.0)
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   claves para las notificaciones en el móvil
//   VAPID_SUBJECT             mailto: de contacto para las notificaciones
// Los días de antelación se leen de la tabla ajustes (se cambian en la app).
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase automáticamente.

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

type Lote = {
  tienda_id: number;
  fecha_caducidad: string;
  cantidad: number;
  productos: { nombre: string } | null;
};

const env = (k: string, d = "") => Deno.env.get(k) ?? d;

function hoyMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
}

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(fecha + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);
}

// Los parámetros de plantilla de WhatsApp no admiten saltos de línea, así que todo va en una línea.
function resumen(lotes: Lote[], hoy: string): string {
  const grupos = new Map<string, string[]>();
  for (const l of lotes) {
    const d = diasEntre(hoy, l.fecha_caducidad);
    const clave = d < 0 ? "Caducados" : d === 0 ? "Caducan hoy" : d === 1 ? "Mañana" : `En ${d} días`;
    const item = `${l.productos?.nombre ?? "?"} (${l.cantidad})`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), item]);
  }
  let texto = [...grupos].map(([k, v]) => `${k}: ${v.join(", ")}`).join(" | ");
  if (texto.length > 700) texto = texto.slice(0, 690).replace(/[^,|]*$/, "") + " …y más";
  return texto;
}

async function enviarWhatsApp(telefono: string, tienda: string, texto: string) {
  const url = `https://graph.facebook.com/${env("GRAPH_API_VERSION", "v23.0")}/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: telefono,
      type: "template",
      template: {
        name: env("WHATSAPP_TEMPLATE", "aviso_caducidad"),
        language: { code: env("WHATSAPP_LANG", "es") },
        components: [{
          type: "body",
          parameters: [{ type: "text", text: tienda }, { type: "text", text: texto }],
        }],
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${await res.text()}`);
}

Deno.serve(async () => {
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const hoy = hoyMadrid();
  const { data: ajustes } = await db.from("ajustes").select("dias_aviso, dias_traspaso, unidades_traspaso").maybeSingle();
  const diasAviso = ajustes?.dias_aviso ?? 3;
  const diasTraspaso = ajustes?.dias_traspaso ?? 6;
  const unidadesTraspaso = ajustes?.unidades_traspaso ?? 5;
  const limite = sumarDias(hoy, Math.max(diasAviso, diasTraspaso));

  const [
    { data: lotes, error: e1 },
    { data: tiendas, error: e2 },
    { data: destinatarios, error: e3 },
    { data: suscripciones, error: e4 },
  ] = await Promise.all([
      db.from("lotes").select("tienda_id, fecha_caducidad, cantidad, productos(nombre)")
        .in("estado", ["activo", "rebajado"]).lte("fecha_caducidad", limite).order("fecha_caducidad"),
      db.from("tiendas").select("id, nombre"),
      db.from("destinatarios").select("telefono, tienda_id").eq("activo", true),
      db.from("suscripciones_push").select("id, endpoint, p256dh, auth, tienda_id"),
    ]);
  const err = e1 ?? e2 ?? e3 ?? e4;
  if (err) return new Response(JSON.stringify({ error: err.message }), { status: 500 });

  const simular = !env("WHATSAPP_TOKEN");
  const conPush = !!env("VAPID_PRIVATE_KEY");
  if (conPush) {
    webpush.setVapidDetails(env("VAPID_SUBJECT", "mailto:avisos@example.com"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));
  }
  const resultado: unknown[] = [];

  for (const t of tiendas ?? []) {
    const todos = (lotes as Lote[] ?? []).filter((l) => l.tienda_id === t.id);
    const deTienda = todos.filter((l) => diasEntre(hoy, l.fecha_caducidad) <= diasAviso);
    // Muchas unidades que caducan en unos días (aún sin rebajar): mejor pasarlas a otra tienda.
    const paraPasar = todos.filter((l) => {
      const d = diasEntre(hoy, l.fecha_caducidad);
      return d > diasAviso && d <= diasTraspaso && l.cantidad >= unidadesTraspaso;
    });
    if (deTienda.length === 0 && paraPasar.length === 0) continue;
    let texto = deTienda.length ? resumen(deTienda, hoy) : "";
    if (paraPasar.length) {
      const lista = paraPasar.map((l) => `${l.productos?.nombre ?? "?"} (${l.cantidad})`).join(", ");
      texto = (texto ? texto + " | " : "") + `Mejor pasar a otra tienda: ${lista}`;
      if (texto.length > 750) texto = texto.slice(0, 745) + " …";
    }
    const tels = (destinatarios ?? []).filter((d) => d.tienda_id === null || d.tienda_id === t.id);
    for (const d of tels) {
      try {
        if (!simular) await enviarWhatsApp(d.telefono, t.nombre, texto);
        resultado.push({ tienda: t.nombre, telefono: d.telefono, texto, enviado: !simular });
      } catch (e) {
        resultado.push({ tienda: t.nombre, telefono: d.telefono, error: String(e) });
      }
    }

    // Notificación en los móviles que tienen elegida esta tienda.
    if (!conPush) continue;
    const caducados = deTienda.filter((l) => l.fecha_caducidad < hoy).length;
    const pronto = deTienda.length - caducados;
    const partes = [
      pronto && `${pronto} caducan pronto`,
      caducados && `${caducados} caducados`,
      paraPasar.length && `${paraPasar.length} para pasar a otra tienda`,
    ].filter(Boolean);
    const titulo = `${t.nombre}: ${partes.join(", ")}`;
    for (const s of (suscripciones ?? []).filter((s) => s.tienda_id === t.id)) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ titulo, texto: texto.slice(0, 200), tag: `caducidades-${t.id}` }),
        );
        resultado.push({ tienda: t.nombre, push: s.id, enviado: true });
      } catch (e) {
        const codigo = (e as { statusCode?: number }).statusCode;
        // 404/410: el móvil ya no acepta notificaciones; se borra la suscripción.
        if (codigo === 404 || codigo === 410) await db.from("suscripciones_push").delete().eq("id", s.id);
        resultado.push({ tienda: t.nombre, push: s.id, error: String(e) });
      }
    }
  }

  return new Response(JSON.stringify({ hoy, simulado: simular, resultado }, null, 2), {
    headers: { "Content-Type": "application/json" },
  });
});
