/**
ᘎ 𝗡𝗮𝗺𝗲 : Hatsu Komik Manga Manhwa Manhua
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://new(.)hatsu(.)to
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const cheerio = require('cheerio');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://new.hatsu.to';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9',
  referer: BASE + '/'
};

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));
const strip = (html) => html ? cheerio.load(String(html)).text().replace(/\s+/g, ' ').trim() : '';

const get = async (path, params = {}) => {
  const r = await axios.get(BASE + path, { params, headers: HEAD, timeout: 30000, validateStatus: () => true });
  if (r.status !== 200 || !r.data || r.data.success !== true) {
    throw new Error(path + ': HTTP ' + r.status + ' ' + ((r.data && r.data.message) || 'gagal'));
  }
  return r.data.data;
};

const item = (x) => {
  const m = x.metadata || {};
  return clean({
    id: x.id,
    slug: x.slug,
    title: x.title,
    url: BASE + '/manga/' + x.slug,
    cover: x.featuredImage,
    type: x.type,
    status: x.status,
    description: strip(x.description),
    genres: (m.genre || []).map((g) => g.name),
    score: m.score,
    views: m.views,
    chapters_count: x.chaptersCount,
    latest_chapter: x.chapter && x.chapter[0] ? x.chapter[0].number : x.lastChapter,
    created_at: x.createdAt,
    updated_at: x.updatedAt || x.lastUpdated
  });
};

const library = async (page, flags = {}, query) => {
  const params = { page };
  if (query) params.query = query;
  for (const key of ['genre', 'author', 'artist', 'type', 'status', 'yearFrom', 'yearTo', 'sortBy', 'sort']) {
    if (flags[key] !== undefined && flags[key] !== true) params[key] = flags[key];
  }
  return get('/api/public/library/search', params);
};

const slugOf = (input) => {
  const m = String(input || '').match(/manga\/([a-z0-9-]+)/i) || String(input || '').match(/^([a-z0-9-]+)$/i);
  return m ? m[1] : '';
};

const actions = {
  search: {
    sampleInput: 'dandadan',
    run: async (input, flags = {}) => {
      if (!input) return err('kata kunci kosong');

      const page = Math.max(Number(flags.page) || 1, 1);
      const r = await library(page, flags, input);
      const items = (r.mangas || []).map(item);
      if (!items.length) return err('search: hasil kosong');

      return ok({ query: input, page, total: r.total, pages: Math.ceil(r.total / 21), items });
    }
  },

  latest: {
    sampleInput: '',
    run: async () => {
      const r = await get('/api/public/manga/updated');
      const items = (Array.isArray(r) ? r : []).map(item);
      if (!items.length) return err('latest: hasil kosong');

      return ok({ total: items.length, items });
    }
  },

  detail: {
    sampleInput: 'dandadan',
    run: async (input) => {
      const slug = slugOf(input);
      if (!slug) return err('detail: slug atau url manga tidak valid');

      const x = await get('/api/public/manga/' + slug);
      if (!x || !x.slug) return err('detail: hasil kosong');

      const m = x.metadata || {};
      const chapters = ((x.chapters && x.chapters.chapters) || []).map((c) => clean({
        id: c.id,
        number: c.number,
        title: c.title,
        slug: c.slug,
        url: BASE + '/manga/' + slug + '/chapter-' + c.number,
        created_at: c.createdAt
      }));

      return ok(clean({
        ...item(x),
        alternate_titles: m.alternateTitles,
        authors: (m.author || []).map((a) => a.name),
        artists: (m.artist || []).map((a) => a.name),
        rank: m.rank,
        is_adult: x.isAdult,
        first_chapter: x.firstChapter && x.firstChapter.number,
        latest_chapter: x.latestChapter && x.latestChapter.number,
        total_chapters: chapters.length,
        chapters
      }));
    }
  },

  chapter: {
    sampleInput: 'dandadan 257',
    run: async (input) => {
      const parts = String(input || '').trim().split(/\s+/);
      const urlMatch = String(input || '').match(/manga\/([a-z0-9-]+)\/chapter-([\d.]+)/i);
      const slug = urlMatch ? urlMatch[1] : slugOf(parts[0]);
      const number = urlMatch ? urlMatch[2] : parts[1];
      if (!slug || !number) return err('chapter: pakai format <slug> <nomor> atau url chapter');

      const x = await get('/api/public/chapter/' + number, { mangaSlug: slug });
      if (!x || !x.id) return err('chapter: hasil kosong');

      const pages = (x.medias || []).slice().sort((a, b) => a.pageNumber - b.pageNumber).map((p) => p.filePath);
      if (!pages.length) return err('chapter: halaman kosong');

      return ok(clean({
        id: x.id,
        title: x.title,
        slug: x.slug,
        number: x.number,
        url: BASE + '/manga/' + slug + '/chapter-' + x.number,
        manga: x.manga ? clean({ id: x.manga.id, title: x.manga.title, slug: x.manga.slug, cover: x.manga.featuredImage }) : undefined,
        total_pages: pages.length,
        pages,
        prev_chapter: x.prevChapter && x.prevChapter.number,
        next_chapter: x.nextChapter && x.nextChapter.number,
        created_at: x.createdAt
      }));
    }
  },

  all: {
    sampleInput: '1',
    run: async (input, flags = {}) => {
      const maxPages = Math.max(Number(input) || 0, 0);
      const seen = new Map();
      let total = 0;
      let pages = 0;
      let fetched = 0;

      for (let page = 1; ; page++) {
        const r = await library(page, flags);
        total = r.total;
        pages = Math.ceil(total / 21);
        fetched = page;

        for (const x of (r.mangas || [])) if (x.slug && !seen.has(x.slug)) seen.set(x.slug, item(x));
        if (page >= pages || (maxPages && page >= maxPages)) break;
        await sleep(300);
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong');

      return ok({ total, pages, fetched_pages: fetched, count: items.length, items });
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci> [--page=1] [--type=MANHWA] [--status=ONGOING]');
    console.log(' node scrape.js latest');
    console.log(' node scrape.js detail <slug atau url manga>');
    console.log(' node scrape.js chapter <slug> <nomor>');
    console.log(' node scrape.js all <jumlah halaman, 0=semua>');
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
