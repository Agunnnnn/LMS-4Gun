import dotenv from 'dotenv'

// .env ada di root repo (bukan folder backend). Di Docker variabel sudah
// dikirim lewat env_file, jadi config ini tidak menimpa apa pun.
dotenv.config({ path: ['../.env', '.env'] })
