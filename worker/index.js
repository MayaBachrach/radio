// MAYU ET AL. cloud library: friends upload MP3s, the schedule updates at once.
// Secrets: FRIEND_CODE (shared with friends, needed for every write).
const MAX_FILE = 15 * 1024 * 1024;
const MAX_LIBRARY = 9 * 1024 * 1024 * 1024; // stay inside the R2 free allowance
const MAX_TRACKS = 30;
const ID = /^[a-f0-9]{16}$/;
const FILE = /^\d{2}\.mp3$/;

const cors = env => ({
  'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, PUT, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
});
const json = (env, data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors(env), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});
class Problem extends Error { constructor(status, message) { super(message); this.status = status; } }

async function authorize(request, env) {
  if (!env.FRIEND_CODE) throw new Problem(503, 'Uploads are not configured yet');
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  // Compare digests so timing does not leak the code.
  const [a, b] = await Promise.all([given, env.FRIEND_CODE].map(v => crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  const x = new Uint8Array(a), y = new Uint8Array(b);
  if (x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) !== 0) throw new Problem(401, 'Wrong friend code');
}

async function librarySize(env) {
  let total = 0, cursor;
  do {
    const page = await env.MUSIC.list({ prefix: 'media/', cursor });
    for (const object of page.objects) total += object.size;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return total;
}

async function upload(request, env, id, file) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_FILE) throw new Problem(413, 'Each song must be under 15 MB');
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_FILE) throw new Problem(413, 'Each song must be under 15 MB');
  const isMp3 = (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (!isMp3) throw new Problem(415, 'Only MP3 files are accepted');
  const key = `media/${id}/${file}`;
  if (await env.MUSIC.head(key)) throw new Problem(409, 'That file was already uploaded');
  if (await librarySize(env) + bytes.length > MAX_LIBRARY) throw new Problem(507, 'The music library is full');
  await env.MUSIC.put(key, bytes, { httpMetadata: { contentType: 'audio/mpeg' } });
  return json(env, { ok: true }, 201);
}

async function seedStation(env) {
  const empty = { name: 'MAYU ET AL.', timeZone: 'Asia/Jerusalem', epoch: 1795046400, playlists: {}, schedule: [] };
  if (!env.SEED_STATION_URL) return empty;
  const response = await fetch(env.SEED_STATION_URL);
  if (!response.ok) throw new Problem(502, 'Could not read the current schedule; try again');
  const station = { ...empty, ...await response.json() };
  const absolute = t => ({ ...t, src: new URL(t.src, env.SEED_STATION_URL).href });
  station.tracks = (station.tracks || []).map(absolute);
  for (const playlist of Object.values(station.playlists)) playlist.tracks = playlist.tracks.map(absolute);
  return station;
}

function text(value, max, label) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Problem(400, 'Invalid ' + label);
  return value.trim();
}

async function schedule(request, env) {
  let body;
  try { body = await request.json(); } catch { throw new Problem(400, 'Invalid request'); }
  const { uploadId, day, hour, replace, tracks } = body || {};
  if (body?.rights !== true) throw new Problem(400, 'Confirm you may share these recordings');
  if (!ID.test(uploadId || '')) throw new Problem(400, 'Invalid upload');
  if (!Number.isInteger(day) || day < 0 || day > 6 || !Number.isInteger(hour) || hour < 0 || hour > 23) throw new Problem(400, 'Invalid day or hour');
  if (!Array.isArray(tracks) || !tracks.length || tracks.length > MAX_TRACKS) throw new Problem(400, `Add 1 to ${MAX_TRACKS} songs`);
  const name = text(body.name, 72, 'playlist name'), curator = text(body.curator, 48, 'your name');
  const clean = [];
  for (const track of tracks) {
    const duration = Number(track?.duration);
    if (!FILE.test(track?.file || '') || !(duration > 0 && duration < 3600)) throw new Problem(400, 'Invalid song');
    const key = `media/${uploadId}/${track.file}`;
    if (!await env.MUSIC.head(key)) throw new Problem(400, 'A song is missing; upload again');
    clean.push({ title: text(track.title, 200, 'song title'), artist: String(track.artist || '').slice(0, 200), duration, src: key });
  }
  const start = String(hour).padStart(2, '0') + ':00';
  // Two friends saving together: write only if nobody changed the file meanwhile.
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await env.MUSIC.get('station.json');
    const station = current ? JSON.parse(await current.text()) : await seedStation(env);
    const taken = s => s.start === start && s.durationMinutes === 60 && s.days?.includes(day);
    if (station.schedule.some(taken) && replace !== true) throw new Problem(409, 'That hour is taken. Tick “replace” to overwrite it.');
    station.schedule = station.schedule.flatMap(s => {
      if (!taken(s)) return [s];
      const days = s.days.filter(d => d !== day);
      return days.length ? [{ ...s, days }] : [];
    });
    station.playlists[uploadId] = { name, curator, tracks: clean };
    station.schedule.push({ days: [day], start, durationMinutes: 60, playlist: uploadId });
    station.fallbackPlaylist ||= uploadId;
    station.shuffle = true;
    const written = await env.MUSIC.put('station.json', JSON.stringify(station), {
      onlyIf: current ? { etagMatches: current.etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/json' },
    });
    if (written) return json(env, { ok: true });
  }
  throw new Problem(503, 'The schedule is busy; try again');
}

// Seeking needs byte ranges.
async function media(request, env, key) {
  const head = await env.MUSIC.head(key);
  if (!head) throw new Problem(404, 'Not found');
  const headers = { ...cors(env), 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable' };
  const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  let offset = 0, length = head.size, status = 200;
  if (match && (match[1] || match[2])) {
    offset = match[1] ? Number(match[1]) : Math.max(0, head.size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), head.size - 1) : head.size - 1;
    if (offset > end) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${head.size}` } });
    length = end - offset + 1; status = 206;
    headers['Content-Range'] = `bytes ${offset}-${end}/${head.size}`;
  }
  headers['Content-Length'] = String(length);
  if (request.method === 'HEAD') return new Response(null, { status, headers });
  const object = await env.MUSIC.get(key, { range: { offset, length } });
  return new Response(object.body, { status, headers });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
      const read = request.method === 'GET' || request.method === 'HEAD';
      if (read && path === '/station.json') {
        const station = await env.MUSIC.get('station.json');
        if (!station) throw new Problem(404, 'No uploads yet');
        return json(env, JSON.parse(await station.text()));
      }
      const file = path.match(/^\/media\/([a-f0-9]{16})\/(\d{2}\.mp3)$/);
      if (read && file) return await media(request, env, `media/${file[1]}/${file[2]}`);
      const put = path.match(/^\/api\/tracks\/([a-f0-9]{16})\/(\d{2}\.mp3)$/);
      if (request.method === 'PUT' && put) { await authorize(request, env); return await upload(request, env, put[1], put[2]); }
      if (request.method === 'POST' && path === '/api/schedule') { await authorize(request, env); return await schedule(request, env); }
      throw new Problem(404, 'Not found');
    } catch (error) {
      if (!(error instanceof Problem)) console.error(error);
      return json(env, { error: error instanceof Problem ? error.message : 'Server error' }, error.status || 500);
    }
  },
};
