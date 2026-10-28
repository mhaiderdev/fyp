import express from 'express';
import mongoose from 'mongoose';

const URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lgu_smart_ai_bus';
const PORT = Number(process.env.MONGO_VIEWER_PORT || 8090);

await mongoose.connect(URI);
const db = mongoose.connection.db;
const dbName = db.databaseName;

const app = express();

const HIDDEN_FIELDS = new Set(['passwordHash', '__v']);

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function cellValue(value) {
  if (value == null) return '—';
  if (value instanceof Date) return value.toLocaleString();
  if (typeof value === 'object' && value._bsontype === 'ObjectId') return String(value);
  if (typeof value === 'object' && value.$oid) return String(value.$oid);
  if (Array.isArray(value) || (typeof value === 'object' && value !== null)) {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function collectColumns(docs) {
  const keys = new Set();
  for (const doc of docs) {
    for (const key of Object.keys(doc)) {
      if (!HIDDEN_FIELDS.has(key)) keys.add(key);
    }
  }
  const preferred = ['_id', 'name', 'email', 'role', 'status', 'phone', 'licenseNumber', 'busRegistrationNumber', 'universityId', 'cnic'];
  const ordered = [];
  for (const key of preferred) {
    if (keys.has(key)) {
      ordered.push(key);
      keys.delete(key);
    }
  }
  return [...ordered, ...[...keys].sort()];
}

function renderTable(docs) {
  if (!docs.length) {
    return '<p class="empty">No documents in this collection.</p>';
  }
  const columns = collectColumns(docs);
  const head = columns.map((c) => `<th>${esc(c)}</th>`).join('');
  const rows = docs
    .map((doc) => {
      const cells = columns
        .map((col) => `<td title="${esc(cellValue(doc[col]))}">${esc(cellValue(doc[col]))}</td>`)
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

const styles = `
  body{font-family:Segoe UI,sans-serif;margin:0;background:#f4f7fb;color:#12263a}
  header{background:#0f3d68;color:#fff;padding:20px 28px}
  header a{color:#dff3ff;text-decoration:none}
  main{max-width:1200px;margin:24px auto;padding:0 16px 40px}
  a{color:#0f3d68;text-decoration:none}
  .card{background:#fff;border:1px solid #d7e0ea;border-radius:12px;padding:16px;margin:12px 0}
  .table-wrap{overflow:auto;max-width:100%}
  table{width:100%;border-collapse:collapse;min-width:640px;font-size:13px}
  th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #e6edf5;vertical-align:top;white-space:nowrap;max-width:280px;overflow:hidden;text-overflow:ellipsis}
  th{background:#eef4fa;position:sticky;top:0;z-index:1}
  tr:hover td{background:#f7fbff}
  .empty{color:#5b6b7c;padding:12px}
  .hint{color:#5b6b7c;font-size:14px}
`;

app.get('/', async (_req, res) => {
  const collections = await db.listCollections().toArray();
  const names = collections.map((c) => c.name).sort();
  const counts = await Promise.all(
    names.map(async (name) => ({ name, count: await db.collection(name).countDocuments() })),
  );

  res.type('html').send(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>MongoDB · ${esc(dbName)}</title>
  <style>${styles}</style>
</head>
<body>
  <header>
    <h1>MongoDB viewer</h1>
    <p>Database: <strong>${esc(dbName)}</strong> · ${esc(URI)}</p>
  </header>
  <main>
    <div class="card">
      <h2>Collections</h2>
      <table>
        <thead><tr><th>Name</th><th>Documents</th></tr></thead>
        <tbody>
        ${counts
          .map(
            (c) =>
              `<tr><td><a href="/c/${encodeURIComponent(c.name)}">${esc(c.name)}</a></td><td>${c.count}</td></tr>`,
          )
          .join('')}
        </tbody>
      </table>
    </div>
    <p class="hint">Open <a href="/c/users">users</a>, <a href="/c/driverprofiles">driverprofiles</a>, or <a href="/c/studentstaffprofiles">studentstaffprofiles</a> to see role data in table form.</p>
  </main>
</body>
</html>`);
});

app.get('/c/:name', async (req, res) => {
  const name = req.params.name;
  const docs = await db.collection(name).find({}).limit(100).toArray();
  res.type('html').send(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(name)} · ${esc(dbName)}</title>
  <style>${styles}</style>
</head>
<body>
  <header>
    <p><a href="/">← All collections</a></p>
    <h1>${esc(name)}</h1>
    <p>${docs.length} document(s) shown (max 100) · table view</p>
  </header>
  <main>
    <div class="card">${renderTable(docs)}</div>
  </main>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`[mongo-viewer] http://localhost:${PORT}/`);
  console.log(`[mongo-viewer] database: ${dbName}`);
});
