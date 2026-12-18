// Envía por WhatsApp, a cada destinatario, los productos que caducan pronto en sus tiendas.
// Se ejecuta una vez al día (ver supabase/programar_avisos.sql).
//
// Variables de entorno (supabase secrets set ...):
//   WHATSAPP_TOKEN            token permanente de la app de Meta
//   WHATSAPP_PHONE_NUMBER_ID  id del número de WhatsApp Business que envía
//   WHATSAPP_TEMPLATE         nombre de la plantilla aprobada (por defecto aviso_caducidad)
//   WHATSAPP_LANG             idioma de la plantilla (por defecto es)
//   GRAPH_API_VERSION         versión de la API de Meta (por defecto v23.0)
//   DIAS_AVISO                días de antelación (por defecto 3)
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase automáticamente.

import { createClient } from "npm:@supabase/supabase-js@2";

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
  const limite = sumarDias(hoy, Number(env("DIAS_AVISO", "3")));

  const [{ data: lotes, error: e1 }, { data: tiendas, error: e2 }, { data: destinatarios, error: e3 }] =
    await Promise.all([
      db.from("lotes").select("tienda_id, fecha_caducidad, cantidad, productos(nombre)")
        .in("estado", ["activo", "rebajado"]).lte("fecha_caducidad", limite).order("fecha_caducidad"),
      db.from("tiendas").select("id, nombre"),
      db.from("destinatarios").select("telefono, tienda_id").eq("activo", true),
    ]);
  const err = e1 ?? e2 ?? e3;
  if (err) return new Response(JSON.stringify({ error: err.message }), { status: 500 });

  const simular = !env("WHATSAPP_TOKEN");
  const resultado: unknown[] = [];

  for (const t of tiendas ?? []) {
    const deTienda = (lotes as Lote[] ?? []).filter((l) => l.tienda_id === t.id);
    if (deTienda.length === 0) continue;
    const texto = resumen(deTienda, hoy);
    const tels = (destinatarios ?? []).filter((d) => d.tienda_id === null || d.tienda_id === t.id);
    for (const d of tels) {
      try {
        if (!simular) await enviarWhatsApp(d.telefono, t.nombre, texto);
        resultado.push({ tienda: t.nombre, telefono: d.telefono, texto, enviado: !simular });
      } catch (e) {
        resultado.push({ tienda: t.nombre, telefono: d.telefono, error: String(e) });
      }
    }
  }

  return new Response(JSON.stringify({ hoy, simulado: simular, resultado }, null, 2), {
    headers: { "Content-Type": "application/json" },
  });
});
