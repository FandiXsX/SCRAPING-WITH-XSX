/**
ᘎ 𝗡𝗮𝗺𝗲 : ToolsForFree Search MP3 MP4
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://toolsforfree(.)app
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const cheerio = require('cheerio');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://toolsforfree.app';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9'
};

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const request = async (config, tries = 3) => {
  for (let i = 1; ; i++) {
    let res;

    try {
      res = await axios({ timeout: 25000, headers: HEAD, validateStatus: () => true, ...config });
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(i * 1000);
      continue;
    }

    if (![429, 502, 503, 504].includes(res.status) || i >= tries) return res;

    const wait = Number(res.headers['retry-after']) * 1000 || i * 1500;
    if (wait > 10000) return res;
    await sleep(wait);
  }
};

const text = (v) => {
  if (!v) return '';
  if (v.simpleText) return v.simpleText;
  if (Array.isArray(v.runs)) return v.runs.map((r) => r.text || '').join('');
  return '';
};

const parseInitialData = (html) => {
  const $ = cheerio.load(html);
  let script = '';

  $('script').each((_, el) => {
    const body = $(el).html() || '';
    if (!script && body.includes('ytInitialData')) script = body;
  });

  const marker = script.indexOf('ytInitialData');
  const equals = marker < 0 ? -1 : script.indexOf('=', marker);
  if (equals < 0) throw new Error('search: ytInitialData tidak ditemukan');

  let json = script.slice(equals + 1).trim();

  if (json[0] === "'" || json[0] === '"') {
    const quote = json[0];
    let raw = '';

    for (let i = 1; i < json.length; i++) {
      if (json[i] === '\\') raw += json[i] + (json[++i] || '');
      else if (json[i] === quote) break;
      else raw += json[i];
    }

    json = raw
      .replace(/\\x([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\\//g, '/')
      .replace(/\\'/g, "'")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < json.length; i++) {
    const c = json[i];

    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }

    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return JSON.parse(json.slice(0, i + 1));
    }
  }

  throw new Error('search: ytInitialData tidak lengkap');
};

const collectVideos = (node, out = []) => {
  if (Array.isArray(node)) {
    for (const item of node) collectVideos(item, out);
    return out;
  }

  if (!node || typeof node !== 'object') return out;
  if (node.videoRenderer) out.push(node.videoRenderer);

  for (const value of Object.values(node)) collectVideos(value, out);

  return out;
};

const videoUrl = (input) => {
  const value = String(input || '').trim();

  if (/^[\w-]{11}$/.test(value)) return 'https://www.youtube.com/watch?v=' + value;
  if (/^https?:\/\//.test(value)) return value;

  return '';
};

const convert = async (input, format, quality) => {
  const url = videoUrl(input);
  if (!url) return err('url atau id video tidak valid');

  const headers = {
    ...HEAD,
    'content-type': 'application/json',
    'x-tff-source': 'web',
    referer: BASE + '/youtube-to-' + format
  };
  const start = await request({
    method: 'POST',
    url: BASE + '/api/youtube/jobs',
    headers,
    data: { url, format, quality, permission: true }
  });

  if (!start.data || typeof start.data !== 'object') return err('convert: response bukan JSON');
  if (start.status !== 201 && start.status !== 200) return err('convert: HTTP ' + start.status + ' ' + (start.data.error || 'gagal'));
  if (!start.data.id) return err('convert: id job kosong');

  let job = start.data;

  for (let i = 0; i < 30 && job.state === 'running'; i++) {
    await sleep(2000);

    const poll = await request({ url: BASE + '/api/youtube/jobs/' + job.id, headers });
    if (!poll.data || typeof poll.data !== 'object') return err('polling: response bukan JSON');
    if (poll.status !== 200) return err('polling: HTTP ' + poll.status + ' ' + (poll.data.error || 'gagal'));

    job = poll.data;
  }

  if (job.state !== 'ready') return err('convert: ' + (job.error || job.state || 'belum siap'));

  return ok({
    id: job.id,
    format: job.format,
    quality,
    state: job.state,
    download: BASE + '/api/youtube/jobs/' + job.id + '/download',
    expiresAt: job.expiresAt,
    expires_at: job.expiresAt ? new Date(job.expiresAt).toISOString() : ''
  });
};

const actions = {
  search: {
    sampleInput: 'me at the zoo',
    run: async (input, flags = {}) => {
      if (!input) return err('kata kunci kosong');

      const limit = Math.min(Math.max(Number(flags.limit) || 20, 1), 50);
      let videos = null;

      for (let attempt = 1; attempt <= 3 && !videos; attempt++) {
        const r = await request({
          url: 'https://www.youtube.com/results',
          params: { search_query: input }
        });

        if (r.status !== 200) return err('search: HTTP ' + r.status);

        try {
          videos = collectVideos(parseInitialData(r.data));
        } catch (e) {
          if (attempt === 3) throw e;
          await sleep(attempt * 1000);
        }
      }

      const seen = new Set();
      const items = [];

      for (const v of videos) {
        const title = text(v.title);
        if (!v.videoId || !title || seen.has(v.videoId)) continue;

        seen.add(v.videoId);

        const thumbs = (v.thumbnail && v.thumbnail.thumbnails) || [];
        const item = {
          id: v.videoId,
          title,
          channel: text(v.ownerText),
          duration: text(v.lengthText),
          views: text(v.viewCountText),
          published: text(v.publishedTimeText),
          url: 'https://www.youtube.com/watch?v=' + v.videoId
        };

        if (thumbs.length) item.thumbnail = thumbs[thumbs.length - 1].url;

        items.push(item);
        if (items.length >= limit) break;
      }

      if (!items.length) return err('search: hasil kosong');

      return ok({ total: items.length, items });
    }
  },

  mp3: {
    needs: ['search'],
    sampleInput: (c) => c.search.data.items[0].url,
    run: async (input, flags = {}) => {
      const quality = Number(flags.quality) || 192;
      if (![128, 192, 256, 320].includes(quality)) return err('quality mp3 harus 128, 192, 256, atau 320');

      return convert(input, 'mp3', quality);
    }
  },

  mp4: {
    needs: ['search'],
    sampleInput: (c) => c.search.data.items[0].url,
    run: async (input, flags = {}) => {
      const quality = Number(flags.quality) || 720;
      if (![480, 720, 1080].includes(quality)) return err('quality mp4 harus 480, 720, atau 1080');

      return convert(input, 'mp4', quality);
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci>');
    console.log(' node scrape.js mp3 <url atau id> [--quality=192]');
    console.log(' node scrape.js mp4 <url atau id> [--quality=720]');
    console.log(' node scrape.js test');
    return;
  }

  const fail = (e) => ({ ok: false, status: 500, creator, source, data: { message: String((e && e.message) || e) } });
  const has = (name) => Object.prototype.hasOwnProperty.call(actions, name);
  const cache = {};

  const parseFlags = (arr) => {
    const flags = {};
    const pos = [];

    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];

      if (!a.startsWith('--')) {
        pos.push(a);
        continue;
      }

      const eq = a.indexOf('=');
      const next = arr[i + 1];

      if (eq > -1) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (next !== undefined && !next.startsWith('--')) flags[a.slice(2)] = arr[++i];
      else flags[a.slice(2)] = true;
    }

    return { flags, pos };
  };

  const getSample = async (name) => {
    const a = actions[name];

    for (const n of (a.needs || [])) {
      const r = await runSample(n);
      if (!r || r.ok !== true) throw new Error('butuh ' + n + ': ' + ((r && r.data && r.data.message) || 'gagal'));
    }

    return typeof a.sampleInput === 'function' ? a.sampleInput(cache) : a.sampleInput;
  };

  const runSample = async (name) => {
    if (!cache[name]) {
      try {
        cache[name] = await actions[name].run(await getSample(name), {});
      } catch (e) {
        cache[name] = fail(e);
      }
    }

    return cache[name];
  };

  const print = (out) => {
    console.log(JSON.stringify(out, null, 2));
    if (!out.ok) process.exitCode = 1;
  };

  const command = argv[0].startsWith('--') ? null : argv[0];
  const { flags, pos } = parseFlags(command ? argv.slice(1) : argv);

  if (command && has(command)) {
    let result;

    try {
      const input = pos.length ? pos.join(' ') : await getSample(command);
      result = await actions[command].run(input, flags);
    } catch (e) {
      result = fail(e);
    }

    return print(result);
  }

  if (command === 'test') {
    const data = {};
    let allOk = true;

    for (const name of Object.keys(actions)) {
      const r = await runSample(name);

      if (!r || r.ok !== true) {
        allOk = false;
        data[name] = { message: (r && r.data && r.data.message) || 'gagal' };
      } else {
        data[name] = r.data;
      }
    }

    const out = { ok: allOk, status: allOk ? 200 : 500, creator, source, data };
    const allowEmpty = Object.keys(actions).filter((n) => actions[n].allowEmpty);
    if (allowEmpty.length) out.allowEmpty = allowEmpty;

    return print(out);
  }

  print({ ok: false, status: 400, creator, source, data: { message: 'Action tidak dikenal: ' + argv[0] + '. Pilihan: ' + Object.keys(actions).join(', ') } });
}

if (require.main === module) main();
