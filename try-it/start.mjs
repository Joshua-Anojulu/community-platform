// Starts the app with made-up data, so that it needs no database. This folder is not part of the pull request.
//
//   npx -y bun try-it/start.mjs               the page as an admin sees it
//   SLOW=3000 npx -y bun try-it/start.mjs     the numbers take three seconds
//   EMPTY=1 npx -y bun try-it/start.mjs       nothing to review, nothing published
//
// Ctrl+C stops it.
import { spawn } from 'node:child_process';

const APP = 'http://localhost:3000';
const DATA = 54999;
const SLOW = Number(process.env.SLOW ?? 0);
const EMPTY = process.env.EMPTY === '1';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();
const by = (display_name, username) => ({ display_name, username });
const id = '11111111-1111-4111-8111-111111111111';

const LATEST = {
  news: [{ id: 1, title: 'Our new academy is open', slug: 'our-new-academy-is-open', published_at: ago(3), profile: by('Precious Plastic', 'precious_plastic') }],
  projects: [
    { id: 2, title: 'Build a sheet press from a car jack and an old oven', slug: 'sheet-press-car-jack', published_at: ago(20), profile: by('Ana Maker', 'ana') },
    { id: 3, title: 'Extruded beams', slug: 'extruded-beams', published_at: ago(100), profile: by('Ben', 'ben') },
  ],
  research: [{ id: 4, title: 'Can we recycle fishing nets at home? Tests with nylon 6 and a small oven', slug: 'fishing-nets', published_at: ago(30), profile: by('A very long workspace name in the middle of Portugal', 'longname') }],
  questions: [{ id: 5, title: 'Which plastic is this?', slug: 'which-plastic', published_at: ago(234), profile: by(null, 'newbie') }],
  remakes: [{ id: 6, created_at: ago(8), project: { title: 'Plastic bench', slug: 'plastic-bench', deleted: false }, profile: by('Chioma', 'chioma') }],
};
const THIS_WEEK = { profiles: 128, news: 1, projects: 9, research: 2, questions: 14, remakes: 3, comments: 86, share_events: 24 };
const LAST_WEEK = { profiles: 1140, news: 2, projects: 6, research: 0, questions: 19, remakes: 1, comments: 71, share_events: 31 };
const ADMIN = { id: 7, auth_id: id, username: 'admin', display_name: 'Admin', roles: ['admin'], type: null, moderation: null };
const LOOK = { site_name: 'Precious Plastic', color_primary: '#fee77b', color_primary_hover: '#ffde45', color_accent: '#83ceeb', color_accent_hover: '#5ec0e4', color_secondary: '#fff0b4' };

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'access-control-allow-origin': '*', ...headers } });
const count = (number) => ({ 'content-range': `*/${number}` });

// Signs the browser in as the made-up admin. A cookie for localhost counts for every port.
function enter() {
  const base64 = (value) => Buffer.from(value).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const user = { id, email: 'admin@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
  const claims = { sub: id, iat: now, exp: now + 36000, aud: 'authenticated', role: 'authenticated', session_id: 'made-up' };
  const token = `${base64('{"alg":"HS256","typ":"JWT"}')}.${base64(JSON.stringify(claims))}.${base64('made-up')}`;
  const session = { access_token: token, refresh_token: 'made-up', token_type: 'bearer', expires_in: 36000, expires_at: now + 36000, user };
  return new Response(null, {
    status: 302,
    headers: { location: `${APP}/admin`, 'set-cookie': `sb-localhost-auth-token=base64-${base64(JSON.stringify(session))}; Path=/; Max-Age=36000` },
  });
}

Bun.serve({
  port: DATA,
  async fetch(request) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/enter') return enter();
    const table = pathname.split('/').pop();
    if (pathname.startsWith('/auth/v1')) return json(table === 'user' ? { id, aud: 'authenticated', role: 'authenticated', email: 'admin@example.com' } : { keys: [] });

    const one = (request.headers.get('accept') ?? '').includes('vnd.pgrst.object');
    const dates = [...searchParams.getAll('published_at'), ...searchParams.getAll('created_at')].filter((each) => /^(gte|lt)\./.test(each));
    if (request.method === 'HEAD' && dates.length) {
      await wait(SLOW);
      const week = dates.some((each) => each.startsWith('lt.')) ? LAST_WEEK : THIS_WEEK;
      return new Response(null, { headers: count(EMPTY ? 0 : week[table]) });
    }
    if (searchParams.get('limit') === '5' && LATEST[table]) {
      await wait(SLOW);
      return json(EMPTY ? [] : LATEST[table]);
    }
    if (table === 'profiles' && searchParams.get('moderation')) return json([], 200, count(EMPTY ? 0 : 3));
    if (table === 'profiles') return json(one ? ADMIN : [ADMIN], 200, { 'content-range': '0-0/1' });
    if (table === 'projects' && searchParams.get('moderation') === 'eq.awaiting-moderation') return json([], 200, count(EMPTY ? 0 : 2));
    if (table === 'tenant_settings') return json(one ? LOOK : [LOOK]);
    if (pathname.includes('/rpc/')) return json(null);
    if (request.method === 'HEAD') return new Response(null, { headers: count(0) });
    return one ? json({ code: 'PGRST116', message: 'none' }, 406) : json([], 200, count(0));
  },
});

const app = spawn(process.execPath, ['./server.js'], {
  env: { ...process.env, SUPABASE_API_URL: `http://localhost:${DATA}`, SUPABASE_KEY: 'made-up', SUPABASE_SERVICE_ROLE_KEY: 'made-up' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
app.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.kill());

console.log('Starting the app. The first time takes a moment.');
while (!(await fetch(`${APP}/admin`, { redirect: 'manual' }).catch(() => undefined))) await wait(500);
console.log(`\nReady: http://localhost:${DATA}/enter\nCtrl+C stops it.`);
if (process.platform === 'darwin') spawn('open', [`http://localhost:${DATA}/enter`]);
