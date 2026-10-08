// Local sandbox: the real game-api edge function (run with Deno) against an
// in-memory stand-in for the Supabase database, plus the real game on
// http://localhost:3000. Nothing here talks to production.
//
//   npm run sandbox
//
// Log in with any code below. Every submission's verdict is printed here.
// State: http://127.0.0.1:54321/__state   Reset: restart the script.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DB_PORT = 54321;
const FN_PORT = 8000;

const now = () => new Date().toISOString();
const users = [
  { id: 1, username: 'Petar', access_code: 'PETAR234', avatar: 'petar' },
  { id: 2, username: 'Pentester', access_code: 'HACKME22', avatar: 'joker' },
  { id: 3, username: 'Tester', access_code: 'TESTCDE2', avatar: 'default' },
].map((u) => ({ high_score: 0, max_floor: 0, max_combo: 0, time_of_result: now(), ...u }));
const attempts = new Map();
const runs = [];

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
};
const eq = (q, k) => (q.get(k) || '').replace(/^eq\./, '');
const color = (c, s) => `\x1b[${c}m${s}\x1b[0m`;

function proxyToFunction(req, res, raw) {
  const fwd = http.request(
    { host: '127.0.0.1', port: FN_PORT, path: '/', method: req.method, headers: { ...req.headers, host: `127.0.0.1:${FN_PORT}` } },
    (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    }
  );
  fwd.on('error', () => send(res, 502, { error: 'edge function not up yet, wait a few seconds' }));
  fwd.end(raw);
}

http
  .createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const q = url.searchParams;

    if (p.startsWith('/functions/v1/game-api')) return proxyToFunction(req, res, raw);
    if (p === '/__state') return send(res, 200, { users, attempts: [...attempts.values()], runs });

    const body = raw ? JSON.parse(raw) : null;
    const single = (req.headers.accept || '').includes('vnd.pgrst.object');

    if (p === '/rest/v1/rpc/rate_limit_hit') return send(res, 200, { allowed: true, retry_after: 0 });

    if (p === '/rest/v1/Result') {
      if (req.method === 'PATCH') {
        const u = users.find((x) => x.id === Number(eq(q, 'id')));
        Object.assign(u, body);
        return send(res, 200, single ? u : [u]);
      }
      if (req.method === 'HEAD') {
        let n = 0;
        if (q.get('high_score')) n = users.filter((u) => u.high_score > Number(q.get('high_score').replace('gt.', ''))).length;
        return send(res, 200, undefined, { 'content-range': `*/${n}` });
      }
      if (q.get('access_code')) {
        const u = users.find((x) => x.access_code === eq(q, 'access_code'));
        if (single) return u ? send(res, 200, u) : send(res, 406, { code: 'PGRST116', message: 'no rows' });
        return send(res, 200, u ? [u] : []);
      }
      // leaderboard
      const rows = [...users].sort((a, b) => b.high_score - a.high_score);
      return send(res, 200, rows, { 'content-range': `0-${rows.length - 1}/${rows.length}` });
    }

    if (p === '/rest/v1/game_run_attempt') {
      if (req.method === 'POST') {
        if (attempts.has(body.run_key)) return send(res, 409, { code: '23505', message: 'duplicate key' });
        attempts.set(body.run_key, { ...body, mismatches: 0 });
        return send(res, 201);
      }
      const a = attempts.get(eq(q, 'run_key'));
      if (req.method === 'GET') {
        if (single) return a ? send(res, 200, a) : send(res, 406, { code: 'PGRST116' });
        return send(res, 200, a ? [a] : []);
      }
      if (req.method === 'PATCH') {
        if (a && !(q.get('first_outcome') && a.first_outcome)) {
          Object.assign(a, body);
          if (body.outcome) {
            const u = users.find((x) => x.id === a.result_id);
            const line = `${u?.username ?? '?'}: ${a.score} pts, floor ${a.max_floor}, combo ${a.max_combo}`;
            console.log(body.outcome === 'accepted' ? color(32, `ACCEPTED  ${line}`) : color(31, `REJECTED  ${body.reason}  (replay: ${line})`));
          }
        }
        return send(res, 204);
      }
    }

    if (p === '/rest/v1/rpc/submit_game_score') {
      const u = users.find((x) => x.access_code === body.p_access_code);
      const isNew = body.p_score > u.high_score;
      if (isNew) Object.assign(u, { high_score: body.p_score, max_floor: body.p_floor, max_combo: body.p_combo, time_of_result: now() });
      return send(res, 200, { ok: true, isNewHighScore: isNew, row: u });
    }

    if (p === '/rest/v1/game_run') {
      runs.push(body);
      if (body.claimed_score != null && body.claimed_score !== body.score) {
        console.log(color(33, `          client claimed ${body.claimed_score}, stored the replay's ${body.score}`));
      }
      return send(res, 201);
    }

    console.error('sandbox db: unhandled', req.method, req.url);
    send(res, 404, { message: 'unhandled in sandbox' });
  })
  .listen(DB_PORT, '127.0.0.1');

// Deno resolves npm: imports per project; give the function its own folder so it
// does not pick up this repo's package.json.
const fnDir = mkdtempSync(path.join(tmpdir(), 'game-api-'));
cpSync(path.join(ROOT, 'supabase/functions/game-api'), fnDir, { recursive: true });
writeFileSync(path.join(fnDir, 'deno.json'), JSON.stringify({ nodeModulesDir: 'auto' }));

const children = [];
const start = (cmd, args, opts) => {
  const c = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  children.push(c);
  return c;
};

const fn = start('npx', ['--yes', 'deno', 'run', '-A', 'index.ts'], {
  cwd: fnDir,
  env: {
    ...process.env,
    SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`,
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sandbox-service-key' }),
    GAME_API_SESSION_SECRET: 'sandbox-secret-not-for-production',
  },
});
const fnLog = (d) => {
  for (const line of String(d).split('\n')) {
    if (line.startsWith('game-api:')) console.log(color(90, `          ${line}`));
    else if (/error/i.test(line) && !/Download|Initialize/.test(line)) console.log(color(90, `fn: ${line}`));
  }
};
fn.stdout.on('data', fnLog);
fn.stderr.on('data', fnLog);

const web = start('npx', ['tsx', 'server.ts'], {
  cwd: ROOT,
  env: { ...process.env, PORT: '3000', VITE_SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`, VITE_SUPABASE_PUBLISHABLE_KEY: 'sandbox' },
});
web.stdout.on('data', (d) => /running/i.test(String(d)) && console.log('game:      http://localhost:3000'));
web.stderr.on('data', (d) => process.stderr.write(d));

console.log(`sandbox db: http://127.0.0.1:${DB_PORT}  (state: /__state)`);
console.log(`codes:      ${users.map((u) => `${u.access_code} (${u.username})`).join(', ')}`);
console.log('first start downloads Deno and supabase-js; give it ~30 s\n');

const stop = () => {
  children.forEach((c) => c.kill());
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
