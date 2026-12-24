/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching'

declare const self: ServiceWorkerGlobalScope

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
self.skipWaiting()

// Notificación enviada por la función avisos-caducidad.
self.addEventListener('push', (event) => {
  const datos = event.data?.json() ?? {}
  event.waitUntil(
    self.registration.showNotification(datos.titulo ?? 'Caducidades', {
      body: datos.texto ?? '',
      icon: self.registration.scope + 'icon-192.png',
      badge: self.registration.scope + 'icon-192.png',
      tag: datos.tag ?? 'caducidades',
      data: { url: datos.url ?? self.registration.scope },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url ?? self.registration.scope
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => 'focus' in v)
      return abierta ? abierta.focus() : self.clients.openWindow(url)
    }),
  )
})
