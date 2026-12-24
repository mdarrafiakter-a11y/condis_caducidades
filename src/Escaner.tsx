import { useEffect, useRef, useState } from 'react'
import { BarcodeDetector as LectorZXing, prepareZXingModule } from 'barcode-detector/ponyfill'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { t } from './i18n'

// Solo los formatos de los productos de supermercado: cuantos menos, más rápido lee.
const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] as const
const INTERVALO_MS = 60

// El lector de respaldo (zxing-cpp en WebAssembly) se sirve desde la propia app, sin depender de otra web.
prepareZXingModule({
  overrides: { locateFile: (ruta: string, prefijo: string) => (ruta.endsWith('.wasm') ? wasmUrl : prefijo + ruta) },
})

type Detector = { detect: (imagen: CanvasImageSource) => Promise<{ rawValue: string }[]> }

// Usa el lector nativo del navegador si lo tiene (Chrome en Android) y si no, el de WebAssembly (iPhone).
async function crearDetector(): Promise<Detector> {
  const Nativo = (globalThis as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } })
    .BarcodeDetector
  if (Nativo) {
    try {
      const soportados = await Nativo.getSupportedFormats()
      const formatos = FORMATOS.filter((f) => soportados.includes(f))
      if (formatos.includes('ean_13')) return new Nativo({ formats: formatos })
    } catch {
      /* se usa el de respaldo */
    }
  }
  return new LectorZXing({ formats: [...FORMATOS] })
}

// Abre la cámara trasera y devuelve el primer código de barras que lee.
// Solo analiza la franja central (donde está la mira), varias veces por segundo y con la cámara a buena resolución.
export function Escaner({
  onCodigo,
  onCerrar,
  mensaje,
}: {
  onCodigo: (c: string) => void
  onCerrar: () => void
  mensaje?: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [pista, setPista] = useState<MediaStreamTrack | null>(null)
  const [linterna, setLinterna] = useState(false)
  const [conLinterna, setConLinterna] = useState(false)

  useEffect(() => {
    let terminado = false
    let stream: MediaStream | undefined
    let temporizador: number | undefined
    const lienzo = document.createElement('canvas')
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })!

    async function iniciar() {
      const detectorPromesa = crearDetector()
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 },
        },
      })
      if (terminado) return stream.getTracks().forEach((p) => p.stop())
      const v = video.current!
      v.srcObject = stream
      await v.play()

      const track = stream.getVideoTracks()[0]
      setPista(track)
      const cap = (track.getCapabilities?.() ?? {}) as Record<string, unknown>
      const avanzadas: Record<string, unknown>[] = []
      if (Array.isArray(cap.focusMode) && cap.focusMode.includes('continuous')) avanzadas.push({ focusMode: 'continuous' })
      // Un poco de zoom deja leer sin acercar tanto el móvil (los iPhone recientes no enfocan muy de cerca).
      const zoom = cap.zoom as { min: number; max: number } | undefined
      if (zoom && zoom.max >= 1.5) avanzadas.push({ zoom: Math.min(2, zoom.max) })
      if (avanzadas.length) await track.applyConstraints({ advanced: avanzadas }).catch(() => {})
      setConLinterna(!!cap.torch)

      const detector = await detectorPromesa
      const analizar = async () => {
        if (terminado) return
        if (v.readyState >= 2 && v.videoWidth) {
          // Franja central: 80 % del ancho y 40 % del alto, como la mira.
          const sw = Math.round(v.videoWidth * 0.8)
          const sh = Math.round(v.videoHeight * 0.4)
          const sx = Math.round((v.videoWidth - sw) / 2)
          const sy = Math.round((v.videoHeight - sh) / 2)
          const escala = Math.min(1, 1280 / sw)
          lienzo.width = Math.round(sw * escala)
          lienzo.height = Math.round(sh * escala)
          ctx.drawImage(v, sx, sy, sw, sh, 0, 0, lienzo.width, lienzo.height)
          try {
            const res = await detector.detect(lienzo)
            const codigo = res.find((r) => r.rawValue)?.rawValue
            if (codigo && !terminado) {
              terminado = true
              navigator.vibrate?.(100)
              stream?.getTracks().forEach((p) => p.stop())
              return onCodigo(codigo)
            }
          } catch {
            /* fotograma no válido: se prueba con el siguiente */
          }
        }
        temporizador = window.setTimeout(analizar, INTERVALO_MS)
      }
      analizar()
    }

    iniciar().catch(() => {
      if (!terminado) onCerrar()
    })
    return () => {
      terminado = true
      clearTimeout(temporizador)
      stream?.getTracks().forEach((p) => p.stop())
    }
  }, [onCodigo, onCerrar])

  async function cambiarLinterna() {
    if (!pista) return
    const nuevo = !linterna
    await pista.applyConstraints({ advanced: [{ torch: nuevo } as MediaTrackConstraintSet] }).catch(() => {})
    setLinterna(nuevo)
  }

  return (
    <div className="escaner">
      <video ref={video} muted playsInline autoPlay />
      <div className="mira" />
      <p className="escaner-texto">{mensaje || t('apunta')}</p>
      {conLinterna && (
        <button className="secundario" onClick={cambiarLinterna}>🔦 {t(linterna ? 'linternaOff' : 'linternaOn')}</button>
      )}
      <button className="secundario" onClick={onCerrar}>{t('escribirCodigo')}</button>
    </div>
  )
}
