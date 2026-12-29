/**
ᘎ 𝗡𝗮𝗺𝗲 : Shinigami All Data
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://s2(.)shinigami(.)mx
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const cheerio = require('cheerio');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://s2.shinigami.mx';
const API = 'https://api.shinigami.io/v1';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9',
  referer: BASE + '/'
};

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const request = async (config, tries = 3) => {
  for (let i = 1; ; i++) {
    let res;

    try {
      res = await axios({ timeout: 20000, headers: HEAD, validateStatus: () => true, ...config });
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

const api = async (path, params) => {
  const r = await request({ url: API + path, params });

  if (r.status !== 200) throw new Error(path + ': HTTP ' + r.status);
  if (!r.data || r.data.retcode !== 0) throw new Error(path + ': ' + ((r.data && r.data.message) || 'retcode ' + (r.data && r.data.retcode)));

  return r.data;
};

const clean = (v) => {
  if (Array.isArray(v)) return v.map(clean).filter((x) => x !== undefined);
  if (v && typeof v === 'object') {
    const out = {};

    for (const [k, x] of Object.entries(v)) {
      const c = clean(x);
      if (c !== undefined) out[k] = c;
    }

    return Object.keys(out).length ? out : undefined;
  }

  if (v === null || v === undefined || v === '') return undefined;
  return v;
};

const names = (tax, key) => ((tax && tax[key]) || []).map((x) => x.name).filter(Boolean);
const statusName = (s) => ({ 1: 'Ongoing', 2: 'Completed', 3: 'Hiatus' })[s] || String(s);

const item = (x) => clean({
  id: x.manga_id,
  title: x.title,
  alternative_title: x.alternative_title,
  url: BASE + '/series/' + x.manga_id,
  cover: x.cover_image_url || x.cover_portrait_url,
  format: names(x.taxonomy, 'Format')[0],
  status: statusName(x.status),
  status_code: x.status,
  rating: x.user_rate,
  rank: x.rank,
  views: x.view_count,
  bookmarks: x.bookmark_count,
  year: x.release_year,
  country: x.country_id,
  genres: names(x.taxonomy, 'Genre'),
  author: names(x.taxonomy, 'Author'),
  artist: names(x.taxonomy, 'Artist'),
  latest_chapter: x.latest_chapter_number,
  latest_chapter_id: x.latest_chapter_id,
  latest_chapter_time: x.latest_chapter_time,
  total_chapters: x.total_chapters,
  description: x.description ? cheerio.load('<div>' + x.description + '</div>')('div').text().trim() : undefined,
  created_at: x.created_at,
  updated_at: x.updated_at
});

const listPage = async (params) => {
  const d = await api('/manga/list', { offset: 0, limit: 100, sort: 'latest', sort_order: 'desc', ...params });
  return { items: (d.data || []).map(item), has_next: !!(d.meta && d.meta.has_next) };
};

const uuidOf = (input, kind) => {
  const m = String(input || '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (!m) throw new Error(kind + ': id atau url tidak valid');
  return m[0];
};

const actions = {
  search: {
    sampleInput: 'solo',
    run: async (input, flags = {}) => {
      if (!input) return err('kata kunci kosong');

      const limit = Math.min(Math.max(Number(flags.limit) || 20, 1), 100);
      const { items, has_next } = await listPage({ q: input, limit });

      if (!items.length) return err('search: hasil kosong');
      return ok({ query: input, total: items.length, has_next, items });
    }
  },

  list: {
    sampleInput: 'latest',
    run: async (input, flags = {}) => {
      const sort = String(input || 'latest').toLowerCase();
      if (!['latest', 'rating'].includes(sort)) return err('list: sort harus latest atau rating');

      const page = Math.max(Number(flags.page) || 1, 1);
      const limit = Math.min(Math.max(Number(flags.limit) || 24, 1), 100);
      const params = { sort, limit, offset: (page - 1) * limit };
      if (flags.genre) params.genre = String(flags.genre).toLowerCase();

      const { items, has_next } = await listPage(params);

      if (!items.length) return err('list: hasil kosong');
      return ok(clean({ sort, genre: flags.genre, page, total: items.length, has_next, items }));
    }
  },

  top: {
    sampleInput: '10',
    run: async (input) => {
      const limit = Math.min(Math.max(Number(input) || 10, 1), 100);
      const d = await api('/manga/top', { limit });
      const items = (d.data || []).map(item);

      if (!items.length) return err('top: hasil kosong');
      return ok({ total: items.length, items });
    }
  },

  detail: {
    needs: ['search'],
    sampleInput: (c) => c.search.data.items[0].url,
    run: async (input) => {
      const id = uuidOf(input, 'detail');
      const d = await api('/manga/detail/' + id);
      const chapters = [];
      let cursor;

      for (let i = 0; i < 50; i++) {
        const params = { limit: 100, sort_by: 'chapter_number', sort_order: 'desc' };
        if (cursor) params.cursor = cursor;

        const c = await api('/chapter/' + id + '/list', params);

        for (const ch of c.data || []) {
          chapters.push(clean({
            id: ch.chapter_id,
            number: ch.chapter_number,
            title: ch.chapter_title || 'Chapter ' + ch.chapter_number,
            url: BASE + '/chapter/' + ch.chapter_id,
            thumbnail: ch.thumbnail_image_url,
            views: ch.view_count,
            release_date: ch.release_date
          }));
        }

        if (!c.meta || !c.meta.has_next || !c.meta.next_cursor) break;
        cursor = c.meta.next_cursor;
        await sleep(200);
      }

      if (!chapters.length) return err('detail: chapter kosong');
      return ok({ ...item(d.data), total_chapters: chapters.length, chapters });
    }
  },

  chapter: {
    needs: ['detail'],
    sampleInput: (c) => c.detail.data.chapters[c.detail.data.chapters.length - 1].url,
    run: async (input) => {
      const id = uuidOf(input, 'chapter');
      const d = await api('/chapter/detail/' + id);
      const x = d.data || {};
      const base = x.base_url || 'https://cdn.shinigami.gg';
      const path = (x.chapter && x.chapter.path) || '';
      const pages = ((x.chapter && x.chapter.data) || []).map((f, i) => ({
        page: i + 1,
        url: base + path + f
      }));

      if (!pages.length) return err('chapter: halaman kosong');

      return ok(clean({
        id: x.chapter_id,
        manga_id: x.manga_id,
        manga_url: BASE + '/series/' + x.manga_id,
        number: x.chapter_number,
        title: x.chapter_title || 'Chapter ' + x.chapter_number,
        url: BASE + '/chapter/' + x.chapter_id,
        thumbnail: x.thumbnail_image_url,
        views: x.view_count,
        release_date: x.release_date,
        prev_chapter_id: x.prev_chapter_id,
        next_chapter_id: x.next_chapter_id,
        total_pages: pages.length,
        pages
      }));
    }
  },

  all: {
    sampleInput: '1',
    run: async (input, flags = {}) => {
      const maxPages = Math.max(Number(input) || 0, 0);
      const sorts = flags.sort ? [String(flags.sort).toLowerCase()] : ['latest', 'rating'];

      for (const s of sorts) {
        if (!['latest', 'rating'].includes(s)) return err('all: sort harus latest atau rating');
      }

      const seen = new Map();
      const perSort = {};

      for (const sort of sorts) {
        let pages = 0;

        for (let offset = 0; ; offset += 100) {
          const params = { sort, limit: 100, offset };
          if (flags.genre) params.genre = String(flags.genre).toLowerCase();

          const { items, has_next } = await listPage(params);
          pages++;

          for (const x of items) {
            if (x.id && !seen.has(x.id)) seen.set(x.id, x);
          }

          if (!has_next || !items.length) break;
          if (maxPages && pages >= maxPages) break;
          await sleep(300);
        }

        perSort[sort] = pages;
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong');

      return ok(clean({
        genre: flags.genre,
        sorts,
        pages: perSort,
        total: items.length,
        note: 'API membatasi tiap sort sampai 1000 item, all menggabungkan sort latest dan rating lalu deduplikasi berdasarkan id',
        items
      }));
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci> [--limit=20]');
    console.log(' node scrape.js list <latest|rating> [--page=1] [--limit=24] [--genre=action]');
    console.log(' node scrape.js top <jumlah>');
    console.log(' node scrape.js detail <id atau url series>');
    console.log(' node scrape.js chapter <id atau url chapter>');
    console.log(' node scrape.js all <jumlah halaman per sort, 0=semua> [--genre=action] [--sort=latest]');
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
