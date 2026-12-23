import 'dotenv/config';
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing. Add it to backend/.env');
  process.exit(1);
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL.replace('sslmode=require', 'sslmode=verify-full'),
  connectionTimeoutMillis: 15000, // a sleeping Neon database needs a moment to wake
});
pool.on('error', (e) => console.error('Database connection lost:', e.message));