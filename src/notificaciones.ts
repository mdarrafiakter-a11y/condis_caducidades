import { supabase } from './supabase'

const CLAVE_VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY

export function notificacionesDisponibles(): boolean {
  return !!CLAVE_VAPID && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function notificacionesActivas(): boolean {
  return notificacionesDisponibles() && Notification.permission === 'granted'
}

function base64AUint8(b64: string): Uint8Array<ArrayBuffer> {
  const relleno = '='.repeat((4 - (b64.length % 4)) % 4)
  const bin = atob((b64 + relleno).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

// Pide permiso y guarda la suscripción de este móvil para la tienda elegida.
export async function activarNotificaciones(tiendaId: number): Promise<string | null> {
  if (!notificacionesDisponibles())
    return 'Este móvil no admite notificaciones. En iPhone, primero añade la app a la pantalla de inicio.'
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') return 'No has dado permiso para las notificaciones.'
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64AUint8(CLAVE_VAPID!) }))
  const j = sub.toJSON()
  const { error } = await supabase
    .from('suscripciones_push')
    .upsert({ endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth, tienda_id: tiendaId }, { onConflict: 'endpoint' })
  return error ? error.message : null
}

// Al cambiar de tienda, el móvil pasa a recibir los avisos de la nueva.
export async function actualizarTiendaNotificaciones(tiendaId: number) {
  if (!notificacionesActivas()) return
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (sub) await supabase.from('suscripciones_push').update({ tienda_id: tiendaId }).eq('endpoint', sub.endpoint)
}
