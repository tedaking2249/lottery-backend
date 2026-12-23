import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { pool } from './db.js';
import { generateWinner, rangeError } from './lottery.js';

export const app = express();
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '5kb' }));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = `id, draw_reference AS "drawReference", min_number AS "minNumber",
  max_number AS "maxNumber", winning_number AS "winningNumber", created_at AS "createdAt"`;

const toDraw = (row) => row && { ...row, id: Number(row.id) };
const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });
const fail = (res, status, message) => res.status(status).json({ success: false, message });

const drawLimit = rateLimit({
  windowMs: 60_000,
  limit: 30,
  message: { success: false, message: 'Too many draws. Wait a minute and try again.' },
});

app.post('/api/draw', drawLimit, async (req, res) => {
  const { minNumber, maxNumber, requestId = randomUUID() } = req.body ?? {};
  const error = rangeError(minNumber, maxNumber);
  if (error) return fail(res, 400, error);
  if (typeof requestId !== 'string' || !UUID.test(requestId))
    return fail(res, 400, 'requestId must be a UUID.');

  const findSaved = async () =>
    (await pool.query(`SELECT ${COLUMNS} FROM draws WHERE request_id = $1`, [requestId])).rows[0];

  // A retry with the same requestId returns the saved draw, never a second winner.
  // One INSERT is one transaction: it is committed before we answer.
  let draw = await findSaved();
  let created = false;
  if (!draw) {
    const inserted = await pool.query(
      `INSERT INTO draws (request_id, min_number, max_number, winning_number)
       VALUES ($1, $2, $3, $4) ON CONFLICT (request_id) DO NOTHING RETURNING ${COLUMNS}`,
      [requestId, minNumber, maxNumber, generateWinner(minNumber, maxNumber)],
    );
    created = inserted.rowCount === 1;
    draw = inserted.rows[0] ?? (await findSaved());
  }
  if (draw.minNumber !== minNumber || draw.maxNumber !== maxNumber)
    return fail(res, 409, 'This requestId was already used for another range.');
  res.status(created ? 201 : 200)
    .json({ success: true, message: 'Winner successfully selected', data: toDraw(draw) });
});

app.get('/api/draws', async (req, res) => {
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 1_000_000);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
  const { from, to } = req.query;
  if ([from, to].some((d) => d && Number.isNaN(Date.parse(d))))
    return fail(res, 400, 'Invalid date filter.');

  const filter = `WHERE ($1::timestamptz IS NULL OR created_at >= $1)
                    AND ($2::timestamptz IS NULL OR created_at < $2)`;
  const dates = [from || null, to || null];
  const [rows, count] = await Promise.all([
    pool.query(`SELECT ${COLUMNS} FROM draws ${filter} ORDER BY id DESC LIMIT $3 OFFSET $4`,
      [...dates, limit, (page - 1) * limit]),
    pool.query(`SELECT COUNT(*)::int AS total FROM draws ${filter}`, dates),
  ]);
  const { total } = count.rows[0];
  ok(res, rows.rows.map(toDraw), { page, total, pages: Math.max(Math.ceil(total / limit), 1) });
});

app.get('/api/draws/latest', async (req, res) => {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM draws ORDER BY id DESC LIMIT 1`);
  ok(res, toDraw(rows[0]) ?? null);
});

app.get('/api/draws/:id', async (req, res) => {
  if (!/^\d{1,15}$/.test(req.params.id)) return fail(res, 400, 'Invalid draw ID.');
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM draws WHERE id = $1`, [req.params.id]);
  if (!rows[0]) return fail(res, 404, 'Draw not found.');
  ok(res, toDraw(rows[0]));
});

app.get('/api/statistics', async (req, res) => {
  const [counts, frequent] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total, COUNT(DISTINCT winning_number)::int AS unique
                FROM draws`),
    pool.query(`SELECT winning_number AS number, COUNT(*)::int AS times FROM draws
                GROUP BY winning_number ORDER BY times DESC, MAX(id) DESC LIMIT 1`),
  ]);
  ok(res, {
    totalDraws: counts.rows[0].total,
    uniqueWinners: counts.rows[0].unique,
    mostFrequent: frequent.rows[0] ?? null,
  });
});

app.use((req, res) => fail(res, 404, 'Not found.'));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return fail(res, 400, 'Invalid JSON.');
  console.error(err.message);
  fail(res, 503, 'The service is unavailable. No result was confirmed.');
});

export default app;
