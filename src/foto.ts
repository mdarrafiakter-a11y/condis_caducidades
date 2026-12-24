import { supabase } from './supabase'

// Reduce la foto a 800 px como máximo y la guarda en Storage. Devuelve la URL pública.
export async function subirFoto(archivo: File, ean: string): Promise<string> {
  const img = await createImageBitmap(archivo)
  const escala = Math.min(1, 800 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * escala)
  canvas.height = Math.round(img.height * escala)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((ok, mal) =>
    canvas.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo procesar la foto'))), 'image/jpeg', 0.8),
  )
  const ruta = `${ean}-${Date.now()}.jpg`
  const { error } = await supabase.storage.from('productos').upload(ruta, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return supabase.storage.from('productos').getPublicUrl(ruta).data.publicUrl
}
