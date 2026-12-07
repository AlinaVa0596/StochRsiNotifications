import express from 'express';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, 'diary.json');

function readDB() {
  try { return JSON.parse(readFileSync(DB_PATH, 'utf8')); } catch { return []; }
}

function writeDB(data) {
  writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
}

const app = express();
app.use(express.json());

app.get('/api/diary', (_req, res) => {
  res.json(readDB());
});

app.post('/api/diary', (req, res) => {
  const entries = readDB();
  entries.push(req.body);
  writeDB(entries);
  res.status(201).json(req.body);
});

app.patch('/api/diary/:id', (req, res) => {
  const entries = readDB();
  const idx = entries.findIndex(e => e.entryId === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  entries[idx] = { ...entries[idx], ...req.body };
  writeDB(entries);
  res.json(entries[idx]);
});

app.delete('/api/diary/:id', (req, res) => {
  const entries = readDB();
  const next = entries.filter(e => e.entryId !== req.params.id);
  if (next.length === entries.length) return res.status(404).json({ error: 'Not found' });
  writeDB(next);
  res.status(204).end();
});

app.delete('/api/diary', (_req, res) => {
  writeDB([]);
  res.status(204).end();
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Diary server running on http://localhost:${PORT}`));
