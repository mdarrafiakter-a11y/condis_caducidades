import { useEffect, useRef } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'

// Abre la cámara trasera y devuelve el primer código de barras que lee.
export function Escaner({ onCodigo, onCerrar }: { onCodigo: (c: string) => void; onCerrar: () => void }) {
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
        alert('No se pudo abrir la cámara. Revisa los permisos o escribe el código a mano.')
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
      <button className="secundario" onClick={onCerrar}>Cancelar</button>
    </div>
  )
}
