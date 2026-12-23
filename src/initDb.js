import { readFile } from 'node:fs/promises';
import { pool } from './db.js';

try {
  await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  console.log('Database is ready.');
} catch (e) {
  console.error('Database setup failed:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}