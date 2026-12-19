import express from "express";
import RateLimit from "express-rate-limit";
import { fileURLToPath } from "url";
import path, { dirname } from "path";
import http from "http";
import os from "os";
import type { PairDropConfig } from "./types.js";

export default class PairDropServer {
  server: http.Server;
  conf: PairDropConfig;

  constructor(conf: PairDropConfig) {
    this.conf = conf;
    const app = express();

    if (conf.rateLimit) {
      const limiter = RateLimit({
        windowMs: 5 * 60 * 1000,
        max: 1000,
        message: 'Too many requests from this IP Address, please try again after 5 minutes.',
        standardHeaders: true,
        legacyHeaders: false,
      });
      app.use(limiter);
      app.set('trust proxy', conf.rateLimit);
      if (!conf.debugMode) {
        console.log("Use DEBUG_MODE=true to find correct number for RATE_LIMIT.");
      }
    }

    const __filename = fileURLToPath(import.meta.url);
    const __dirname = dirname(__filename);
    const publicPathAbs = path.join(__dirname, 'public');

    // CORS / friendly headers for local LAN usage
    app.use((_, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Referrer-Policy', 'no-referrer');
      next();
    });

    app.use(express.static(publicPathAbs, { maxAge: conf.debugMode ? 0 : '1h' }));

    if (conf.debugMode && conf.rateLimit) {
      console.debug("----DEBUG RATE_LIMIT----");
      console.debug("To find out the correct value for RATE_LIMIT go to '/ip' and ensure the returned IP-address is the IP-address of your client.");
      app.get('/ip', (req, res) => { res.send(req.ip); });
    }

    app.get('/config', (_req, res) => {
      res.send({ signalingServer: conf.signalingServer, buttons: conf.buttons });
    });

    // Mandala integration: expose LAN info for QR code / pairing UX
    app.get('/info', (req, res) => {
      const host = req.headers.host ?? `localhost:${conf.port}`;
      const protocol = (req.headers['x-forwarded-proto'] as string) || 'http';
      const urls = getLanUrls(conf.port, protocol);
      res.json({
        name: 'Mandala PairDrop',
        version: '1.0.0',
        host,
        port: conf.port,
        urls,
        primaryUrl: urls[0] ?? `${protocol}://${host}`,
      });
    });

    app.get('/health', (_req, res) => {
      res.json({ ok: true, ts: Date.now() });
    });

    // Fallback to index.html for SPA-like navigation
    app.get('/', (_req, res) => {
      res.sendFile(path.join(publicPathAbs, 'index.html'));
    });

    app.use((req, res) => {
      // For non-file requests, serve index (pairdrop client handles routing)
      if (req.accepts('html')) {
        res.sendFile(path.join(publicPathAbs, 'index.html'));
      } else {
        res.status(404).send('Not found');
      }
    });

    const hostname = conf.localhostOnly ? '127.0.0.1' : undefined;
    const server = http.createServer(app);

    server.listen(conf.port, hostname);

    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`[pairdrop] Port ${conf.port} sudah dipakai.`);
        console.error(err);
        process.exit(1);
      }
      console.error('[pairdrop] server error', err);
    });

    this.server = server;
  }
}

export function getLanUrls(port: number, protocol = 'http'): string[] {
  const nets = os.networkInterfaces();
  const urls: string[] = [];
  for (const name of Object.keys(nets)) {
    const addrs = nets[name] ?? [];
    for (const addr of addrs) {
      if (addr.internal) continue;
      if (addr.family === 'IPv4') {
        urls.push(`${protocol}://${addr.address}:${port}`);
      }
    }
  }
  // Stable ordering: prefer 192.168/10. ranges first
  urls.sort((a, b) => scoreUrl(a) - scoreUrl(b));
  return urls;
}

function scoreUrl(url: string): number {
  if (url.includes('192.168.')) return 0;
  if (url.includes('10.')) return 1;
  if (url.includes('172.')) return 2;
  return 3;
}
