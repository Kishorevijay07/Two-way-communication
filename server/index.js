import http from 'node:http';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { loadMessages, allMessages, addMessage, importMessages } from './messages.js';

try { process.loadEnvFile(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
let users;
try { users = JSON.parse(process.env.USERS_JSON); } catch { throw new Error('Run npm run setup to configure both accounts.'); }
if (!users?.me?.hash || !users?.friend?.hash) throw new Error('Run npm run setup to configure both accounts.');
await loadMessages();
const sessions = new Map(), attempts = new Map();
const ttl = 12 * 60 * 60 * 1000;
const wss = new WebSocketServer({ noServer: true, maxPayload: 20000 });
const token = req => /(?:^|;\s*)session=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
const identity = req => { const session = sessions.get(token(req)); return session?.expires > Date.now() ? session.user : null; };
const originOK = req => { try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
const cookie = value => `session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${value ? ttl / 1000 : 0}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
const readBody = async (req, limit = 4096) => { let body = ''; for await (const chunk of req) { body += chunk; if (body.length > limit) throw new Error('Request too large'); } return JSON.parse(body); };
const broadcast = event => { const data = JSON.stringify(event); for (const client of wss.clients) if (client.readyState === WebSocket.OPEN && sessions.get(client.session)?.expires > Date.now()) client.send(data); };
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' ws: wss:; style-src 'self'; img-src 'self' blob:; frame-ancestors 'none'");
  try {
    const user = identity(req);
    if (req.url === '/api/session' && req.method === 'GET') return json(res, user ? 200 : 401, { user: user ? { id: user, name: users[user].name } : null });
    if (req.url === '/api/login' && req.method === 'POST') {
      if (!originOK(req)) return json(res, 403, { error: 'Invalid origin' });
      const ip = req.socket.remoteAddress, entry = attempts.get(ip);
      if (entry && entry.until > Date.now() && entry.count >= 5) return json(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
      const body = await readBody(req);
      const account = users[body.user];
      let valid = false;
      if (account && typeof body.password === 'string') { const [salt, digest] = account.hash.split(':'); valid = timingSafeEqual(scryptSync(body.password, salt, 64), Buffer.from(digest, 'hex')); }
      if (!valid) { const a = entry?.until > Date.now() ? entry : { count: 0, until: Date.now() + 900000 }; a.count++; attempts.set(ip, a); return json(res, 401, { error: 'Account or password is incorrect.' }); }
      attempts.delete(ip); const id = randomBytes(32).toString('hex'); sessions.set(id, { user: body.user, expires: Date.now() + ttl });
      res.setHeader('Set-Cookie', cookie(id)); return json(res, 200, { user: { id: body.user, name: account.name } });
    }
    if (req.url === '/api/logout' && req.method === 'POST') {
      if (!originOK(req)) return json(res, 403, { error: 'Invalid origin' });
      const id = token(req); sessions.delete(id); for (const client of wss.clients) if (client.session === id) client.close(4001, 'Logged out');
      res.setHeader('Set-Cookie', cookie('')); return json(res, 200, { ok: true });
    }
    if (req.url === '/api/messages' && req.method === 'GET') return user ? json(res, 200, { messages: allMessages() }) : json(res, 401, { error: 'Log in first' });
    if (req.url === '/api/messages/import' && req.method === 'POST') {
      if (!originOK(req)) return json(res, 403, { error: 'Invalid origin' });
      if (!user) return json(res, 401, { error: 'Log in first' });
      const { messages } = await readBody(req, 20 * 1024 * 1024);
      if (!Array.isArray(messages) || messages.length > 50000 || messages.some(m => !m || !/^[\w-]{1,80}$/.test(m.id || '') || typeof m.text !== 'string' || !m.text.trim() || m.text.length > 10000 || !Number.isFinite(Date.parse(m.createdAt)))) return json(res, 400, { error: 'Invalid backup' });
      const imported = await importMessages(messages.map(m => ({ id: m.id, text: m.text, createdAt: new Date(m.createdAt).toISOString(), sender: user, senderName: users[user].name })));
      if (imported.length) broadcast({ type: 'sync' });
      return json(res, 200, { imported: imported.length });
    }
    if (req.url.startsWith('/api/')) return json(res, 404, { error: 'Not found' });
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    const root = path.resolve('dist'); const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep) && file !== root) return json(res, 403, { error: 'Forbidden' });
    let target = file; try { if (!(await stat(target)).isFile()) target = path.join(root, 'index.html'); } catch { target = path.join(root, 'index.html'); }
    const data = await readFile(target); res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[path.extname(target)] || 'application/octet-stream'); res.end(data);
  } catch { json(res, 400, { error: 'Request could not be processed' }); }
});
server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/ws' || !originOK(req) || !identity(req)) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => { ws.session = token(req); wss.emit('connection', ws); });
});
wss.on('connection', ws => ws.on('message', async raw => {
  const user = sessions.get(ws.session)?.user;
  if (!user || sessions.get(ws.session).expires <= Date.now()) return ws.close(4001, 'Session expired');
  try {
    const m = JSON.parse(raw);
    if (m.type !== 'message' || typeof m.id !== 'string' || !/^[\w-]{1,80}$/.test(m.id) || typeof m.text !== 'string' || !m.text.trim() || m.text.length > 10000) return;
    const { message, created } = await addMessage({ id: m.id, text: m.text.trim(), createdAt: new Date().toISOString(), sender: user, senderName: users[user].name });
    if (created) broadcast({ type: 'message', message }); else ws.send(JSON.stringify({ type: 'message', message }));
  } catch { ws.send(JSON.stringify({ type: 'error', error: 'Message could not be saved.' })); }
}));
setInterval(() => { for (const [id, session] of sessions) if (session.expires <= Date.now()) sessions.delete(id); for (const [ip, entry] of attempts) if (entry.until <= Date.now()) attempts.delete(ip); for (const client of wss.clients) if (!sessions.has(client.session)) client.close(4001, 'Session expired'); }, 30000).unref();
server.listen(Number(process.env.PORT || 3001), process.env.HOST || '127.0.0.1', () => console.log(`Chat server listening on port ${process.env.PORT || 3001}`));
