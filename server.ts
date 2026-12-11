import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import express from 'express';
import { handleWorkshopApi } from './shared/workshopHandler.ts';
import type { SqlExecutor, SqlValue } from './shared/sql.ts';

function openLocalSqlite(): Database.Database {
  try {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const db = new Database(path.join(dataDir, 'inkpages.sqlite'));
    db.pragma('journal_mode = WAL');
    return db;
  } catch {
    return new Database(':memory:');
  }
}

const sqliteDb = openLocalSqlite();

const localSqlExecutor: SqlExecutor = {
  async all<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return sqliteDb.prepare(sql).all(...params) as T[];
  },
  async first<T = Record<string, unknown>>(
    sql: string,
    params: SqlValue[] = []
  ): Promise<T | null> {
    const row = sqliteDb.prepare(sql).get(...params) as T | undefined;
    return row ?? null;
  },
  async run(sql: string, params: SqlValue[] = []): Promise<void> {
    sqliteDb.prepare(sql).run(...params);
  },
};

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const app = express();
app.set('trust proxy', 1);

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// Bridge all /api/* requests to the exact same Web-Standard handler used on Cloudflare Pages + D1
app.all('/api/*', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
  try {
    const proto =
      (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() ||
      req.protocol ||
      'http';
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host || 'localhost:3000';
    const fullUrl = `${proto}://${host}${req.originalUrl}`;

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') {
        headers.set(key, value);
      } else if (Array.isArray(value)) {
        headers.set(key, value.join(', '));
      }
    }

    const method = req.method.toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const rawBody =
      hasBody && Buffer.isBuffer(req.body) && req.body.length > 0
        ? new Uint8Array(req.body)
        : undefined;

    const webRequest = new Request(fullUrl, {
      method,
      headers,
      body: rawBody,
    });

    const webResponse = await handleWorkshopApi(webRequest, {
      db: localSqlExecutor,
      sessionSecret: SESSION_SECRET,
      geminiApiKey: process.env.GEMINI_API_KEY,
      adminSetupToken: process.env.ADMIN_SETUP_TOKEN,
      registrationInviteCode: process.env.REGISTRATION_INVITE_CODE,
      isHttps: proto === 'https',
    });

    res.status(webResponse.status);
    webResponse.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    const text = await webResponse.text();
    res.send(text);
  } catch (err) {
    console.error('API handler error:', err);
    res.status(500).json({ error: '服务端处理请求时发生异常，请稍后重试。' });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('App not built');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`纸间 InkPages 服务端已启动：http://0.0.0.0:${port}`);
  });
}

void startServer();
