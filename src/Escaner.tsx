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
// Analiza la imagen varias veces por segundo con la cámara a buena resolución.
// Si la cámara no lee (poca luz, móvil antiguo), se puede hacer una foto del código.
export function Escaner({
  onCodigo,
  onCerrar,
  onSalir,
  mensaje,
}: {
  onCodigo: (c: string) => void
  onCerrar: () => void
  onSalir?: () => void
  mensaje?: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [pista, setPista] = useState<MediaStreamTrack | null>(null)
  const [linterna, setLinterna] = useState(false)
  const [conLinterna, setConLinterna] = useState(false)
  const [fotoMal, setFotoMal] = useState(false)

  useEffect(() => {
    let terminado = false
    let stream: MediaStream | undefined
    let temporizador: number | undefined
    let vuelta = 0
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
      if (avanzadas.length) await track.applyConstraints({ advanced: avanzadas }).catch(() => {})
      setConLinterna(!!cap.torch)

      const detector = await detectorPromesa
      const analizar = async () => {
        if (terminado) return
        if (v.readyState >= 2 && v.videoWidth) {
          // Se alterna entre la franja central (todo el ancho, la mitad del alto) y la imagen entera,
          // para leer tanto si el código está lejos como si ocupa casi toda la pantalla.
          vuelta++
          const vw = v.videoWidth
          const vh = v.videoHeight
          const sh = vuelta % 2 ? Math.round(vh * 0.5) : vh
          const sy = Math.round((vh - sh) / 2)
          const escala = Math.min(1, 1280 / Math.max(vw, sh))
          lienzo.width = Math.round(vw * escala)
          lienzo.height = Math.round(sh * escala)
          ctx.drawImage(v, 0, sy, vw, sh, 0, 0, lienzo.width, lienzo.height)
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

  async function leerFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    setFotoMal(false)
    try {
      const imagen = await createImageBitmap(archivo)
      const detector = await crearDetector()
      const res = await detector.detect(imagen)
      const codigo = res.find((r) => r.rawValue)?.rawValue
      if (codigo) {
        navigator.vibrate?.(100)
        pista?.stop()
        return onCodigo(codigo)
      }
    } catch {
      /* se avisa abajo */
    }
    setFotoMal(true)
  }

  async function cambiarLinterna() {
    if (!pista) return
    const nuevo = !linterna
    await pista.applyConstraints({ advanced: [{ torch: nuevo } as MediaTrackConstraintSet] }).catch(() => {})
    setLinterna(nuevo)
  }

  return (
    <div className="escaner">
      <div className="visor">
        <video ref={video} muted playsInline autoPlay />
        <div className="mira" />
        {onSalir && (
          <button className="salir-escaner" onClick={onSalir} aria-label={t('salirEscaner')}>← {t('salirEscaner')}</button>
        )}
      </div>
      <p className="escaner-texto">{fotoMal ? t('fotoSinCodigo') : mensaje || t('apunta')}</p>
      <div className="botones-escaner">
        {conLinterna && (
          <button onClick={cambiarLinterna}>🔦 {t(linterna ? 'linternaOff' : 'linternaOn')}</button>
        )}
        <label>
          📷 {t('fotoCodigo')}
          <input type="file" accept="image/*" capture="environment" onChange={leerFoto} />
        </label>
        <button onClick={onCerrar}>{t('escribirCodigo')}</button>
      </div>
    </div>
  )
}
