import { useEffect, useRef } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { t } from './i18n'

// Abre la cámara trasera y devuelve el primer código de barras que lee.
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

  useEffect(() => {
    let controles: IScannerControls | undefined
    let terminado = false
    const lector = new BrowserMultiFormatReader()
    lector
      .decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current!, (res, _err, ctrl) => {
        if (res && !terminado) {
          terminado = true
          ctrl.stop()
          navigator.vibrate?.(100)
          onCodigo(res.getText())
        }
      })
      .then((c) => {
        controles = c
        if (terminado) c.stop()
      })
      .catch(() => {
        onCerrar()
      })
    return () => {
      terminado = true
      controles?.stop()
    }
  }, [onCodigo, onCerrar])

  return (
    <div className="escaner">
      <video ref={video} muted playsInline />
      <div className="mira" />
      <p className="escaner-texto">{mensaje || t('apunta')}</p>
      <button className="secundario" onClick={onCerrar}>{t('escribirCodigo')}</button>
    </div>
  )
}
