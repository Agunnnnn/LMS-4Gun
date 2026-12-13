// .env ada di root repo (bukan folder backend). Di Docker atau Vercel variabel
// sudah dikirim lewat environment, jadi dotenv hanya dimuat saat lokal.
if (!process.env.VERCEL) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('dotenv').config({ path: ['../.env', '.env'] })
  } catch {
    // Abaikan jika dotenv tidak tersedia di runtime produksi.
  }
}
