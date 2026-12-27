/**
 * Fotoğraf, kaydın sahibinin kendi klasöründe mi? Hizmet anahtarı bütün klasörleri okuyabildiği için sunucuda
 * çalışan okumalar (kalem-doldur, planli-tarama) fotoğrafı indirmeden önce buna bakar.
 */
export function kendiFotografi(k: { user_id: string; image_path: string }): boolean {
  return k.image_path.startsWith(`${k.user_id}/`) && !k.image_path.split('/').includes('..');
}
