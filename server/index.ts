import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AVATARS_DIR, isVoucherExpired, store } from './store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const app = express();
app.use(express.json({ limit: '8mb' }));

// Static local technician avatars
app.use('/avatars', express.static(AVATARS_DIR, { maxAge: '1d' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Bootstrap data
app.get('/api/bootstrap', (_req, res) => {
  res.json({
    config: store.getConfig(),
    technicians: store.getTechnicians(),
    stats: store.getStats(),
  });
});

// Update store config (name/subtitle)
app.put('/api/config', async (req, res) => {
  try {
    const config = await store.updateConfig({
      storeName: req.body?.storeName,
      storeSubtitle: req.body?.storeSubtitle,
    });
    res.json({ ok: true, config });
  } catch (err) {
    res.status(400).json({ ok: false, message: (err as Error).message });
  }
});

// Technicians CRUD
app.get('/api/technicians', (_req, res) => {
  res.json({ technicians: store.getTechnicians() });
});

app.post('/api/technicians', async (req, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    if (!name) {
      res.status(400).json({ ok: false, message: '请输入技师姓名' });
      return;
    }
    const technician = await store.addTechnician({
      name,
      title: req.body?.title,
      avatarDataUrl: req.body?.avatarDataUrl,
    });
    res.status(201).json({ ok: true, technician, technicians: store.getTechnicians() });
  } catch (err) {
    res.status(400).json({ ok: false, message: (err as Error).message });
  }
});

app.put('/api/technicians/:id', async (req, res) => {
  try {
    const updated = await store.updateTechnician(req.params.id, {
      name: req.body?.name,
      title: req.body?.title,
      avatarDataUrl: req.body?.avatarDataUrl,
    });
    if (!updated) {
      res.status(404).json({ ok: false, message: '未找到该技师' });
      return;
    }
    res.json({ ok: true, technician: updated, technicians: store.getTechnicians() });
  } catch (err) {
    res.status(400).json({ ok: false, message: (err as Error).message });
  }
});

app.delete('/api/technicians/:id', async (req, res) => {
  try {
    const removed = await store.deleteTechnician(req.params.id);
    if (!removed) {
      res.status(404).json({ ok: false, message: '未找到该技师' });
      return;
    }
    res.json({ ok: true, technicians: store.getTechnicians() });
  } catch (err) {
    res.status(400).json({ ok: false, message: (err as Error).message });
  }
});

// Issue a new voucher from the 300-code local table
app.post('/api/vouchers/issue', async (req, res) => {
  try {
    const technicianId = String(req.body?.technicianId ?? '').trim();
    const result = await store.issueVoucher(technicianId);
    if (!result.ok) {
      const code = result.errorCode === 'QUOTA_EXHAUSTED' ? 410 : 400;
      res.status(code).json(result);
      return;
    }
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, message: (err as Error).message });
  }
});

// Verify & redeem a scanned or manually entered voucher code
app.post('/api/vouchers/verify', async (req, res) => {
  try {
    const rawCode = String(req.body?.code ?? '').trim();
    if (!rawCode) {
      res.status(400).json({
        ok: false,
        status: 'NOT_FOUND',
        message: '请输入或扫描券码',
      });
      return;
    }
    const result = await store.verifyAndRedeem(rawCode);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, message: (err as Error).message });
  }
});

// List voucher records / 300-code table
app.get('/api/vouchers', (req, res) => {
  const filter = String(req.query.filter || 'used');
  const query = String(req.query.q || '').trim().toUpperCase();
  const allCodes = store.getCodes();
  const now = Date.now();

  let list = allCodes;
  if (filter === 'used') {
    // issued or redeemed, newest issued first
    list = allCodes
      .filter((c) => c.status !== 'available')
      .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
  } else if (filter === 'active') {
    list = allCodes
      .filter((c) => c.status === 'issued' && !isVoucherExpired(c, now))
      .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
  } else if (filter === 'redeemed') {
    list = allCodes
      .filter((c) => c.status === 'redeemed')
      .sort((a, b) => (b.redeemedAt || '').localeCompare(a.redeemedAt || ''));
  } else if (filter === 'expired') {
    list = allCodes
      .filter((c) => c.status === 'issued' && isVoucherExpired(c, now))
      .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
  } else if (filter === 'available') {
    list = allCodes.filter((c) => c.status === 'available');
  }

  if (query) {
    const compactQ = query.replace(/[^A-Z0-9]/g, '');
    list = list.filter(
      (c) =>
        c.code.toUpperCase().includes(query) ||
        c.code.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(compactQ) ||
        (c.technicianName && c.technicianName.toUpperCase().includes(query)) ||
        String(c.index).padStart(3, '0').includes(query)
    );
  }

  res.json({
    vouchers: list,
    stats: store.getStats(),
  });
});

// Download local data backup
app.get('/api/backup', (_req, res) => {
  const payload = {
    exportedAt: new Date().toISOString(),
    config: store.getConfig(),
    technicians: store.getTechnicians(),
    stats: store.getStats(),
    codes: store.getCodes(),
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="voucher-backup-${new Date().toISOString().slice(0, 10)}.json"`
  );
  res.send(JSON.stringify(payload, null, 2));
});

// Serve built React app in production
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '0.0.0.0';
const certPath = process.env.SSL_CERT || path.join(ROOT_DIR, 'certs', 'cert.pem');
const keyPath = process.env.SSL_KEY || path.join(ROOT_DIR, 'certs', 'key.pem');

if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
  const httpsServer = https.createServer(
    {
      cert: fs.readFileSync(certPath),
      key: fs.readFileSync(keyPath),
    },
    app
  );
  httpsServer.listen(PORT, HOST, () => {
    console.log(`🔒 HTTPS 服务已启动: https://localhost:${PORT}`);
  });
} else {
  const httpServer = http.createServer(app);
  httpServer.listen(PORT, HOST, () => {
    console.log(`🚀 服务已启动: http://localhost:${PORT}`);
  });
}
