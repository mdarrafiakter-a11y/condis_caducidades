import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const demo = process.env.VITE_DEMO === '1'

// En la versión de prueba no hay service worker (no hace falta) y se añade una descripción de la página.
const metaDemo: Plugin = {
  name: 'meta-demo',
  transformIndexHtml: (html) =>
    html.replace(
      '</title>',
      '</title>\n    <meta name="claude:search" content="Versión de prueba de una app móvil para controlar fechas de caducidad en cuatro supermercados. Se elige la tienda, se ve un calendario con los productos que caducan pronto, se escanean productos y se marcan como rebajados, retirados o vendidos. Usa datos de ejemplo." />',
    ),
}

export default defineConfig({
  // En GitHub Pages la app vive en /condis_caducidades/; BASE_PATH lo indica al compilar.
  base: demo ? './' : process.env.BASE_PATH || '/',
  plugins: [
    react(),
    demo ? metaDemo : VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: { maximumFileSizeToCacheInBytes: 3_000_000 },
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Caducidades',
        short_name: 'Caducidades',
        description: 'Control de caducidades de las tiendas',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f4f5f7',
        theme_color: '#1f5fbf',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  build: demo ? { outDir: 'dist-demo' } : {},
})
