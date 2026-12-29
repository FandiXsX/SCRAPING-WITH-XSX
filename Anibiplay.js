/**
ᘎ 𝗡𝗮𝗺𝗲 : AnibiPlay Jadwal Anime Katalog
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://anibiplay(.)net
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const cheerio = require('cheerio');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://anibiplay.net';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9',
  referer: BASE + '/'
};

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));
const text = ($, el) => $(el).text().replace(/\s+/g, ' ').trim();

const getHtml = async (url, params) => {
  const r = await axios.get(url, { params, headers: HEAD, timeout: 30000, validateStatus: () => true, maxRedirects: 5 });
  if (r.status !== 200) throw new Error(url + ': HTTP ' + r.status);
  return r.data;
};

const cards = (html) => {
  const $ = cheerio.load(html);
  const seen = new Map();

  $('a[href*="/anime/"]').each((_, a) => {
    const href = $(a).attr('href') || '';
    const m = href.match(/\/anime\/([^/?#]+)/);
    if (!m || seen.has(m[1])) return;

    const img = $(a).find('img').first();
    const label = text($, a);
    const title = (img.attr('alt') || label).replace(/^Poster\s+/i, '');
    if (!title) return;

    seen.set(m[1], clean({
      slug: m[1],
      title,
      url: BASE + '/anime/' + m[1],
      cover: img.attr('src') || img.attr('data-src'),
      info: label !== title ? label : undefined
    }));
  });

  return [...seen.values()];
};

const totalOf = (html) => {
  const m = cheerio.load(html)('body').text().match(/dari\s+([\d.]+)\s+hasil/) || cheerio.load(html)('body').text().match(/([\d.]+)\s+judul di katalog/);
  return m ? Number(m[1].replace(/\./g, '')) : undefined;
};

const slugOf = (input) => {
  const m = String(input || '').match(/anime\/([^/?#]+)/) || String(input || '').match(/^([a-z0-9-]+)$/i);
  return m ? m[1] : '';
};

const actions = {
  search: {
    sampleInput: 'one piece',
    run: async (input) => {
      if (!input) return err('kata kunci kosong');

      const html = await getHtml(BASE + '/search', { q: input });
      const items = cards(html);
      if (!items.length) return err('search: hasil kosong');

      return ok({ query: input, total: items.length, items });
    }
  },

  jadwal: {
    sampleInput: '',
    run: async () => {
      const html = await getHtml(BASE + '/jadwal');
      const $ = cheerio.load(html);
      const days = {};

      for (const day of ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']) {
        const section = $('#' + day);
        const items = [];
        section.find('a[href*="/anime/"]').each((_, a) => {
          const href = $(a).attr('href') || '';
          const m = href.match(/\/anime\/([^/?#]+)/);
          if (!m) return;
          const img = $(a).find('img').first();
          items.push(clean({
            slug: m[1],
            title: img.attr('alt') || text($, a),
            url: BASE + '/anime/' + m[1],
            cover: img.attr('src') || img.attr('data-src'),
            info: text($, a)
          }));
        });
        days[day] = items;
      }

      const total = Object.values(days).reduce((n, x) => n + x.length, 0);
      if (!total) return err('jadwal: hasil kosong');

      return ok({ total, days });
    }
  },

  genre: {
    sampleInput: 'action',
    run: async (input, flags = {}) => {
      const slug = slugOf(input || 'action');
      const page = Math.max(Number(flags.page) || 1, 1);
      const html = await getHtml(BASE + '/genre/' + slug, { page });
      const items = cards(html);
      if (!items.length) return err('genre: hasil kosong');

      return ok({ genre: slug, page, total: items.length, items });
    }
  },

  detail: {
    sampleInput: 'one-piece',
    run: async (input) => {
      const slug = slugOf(input);
      if (!slug) return err('detail: slug atau url anime tidak valid');

      const html = await getHtml(BASE + '/anime/' + slug);
      const $ = cheerio.load(html);
      const episodes = new Map();

      $('a[href*="/watch/' + slug + '/"]').each((_, a) => {
        const href = $(a).attr('href') || '';
        const m = href.match(/watch\/[^/]+\/(\d+)/);
        if (!m || episodes.has(m[1])) return;
        episodes.set(m[1], clean({
          episode: Number(m[1]),
          title: text($, a),
          url: BASE + '/watch/' + slug + '/' + m[1]
        }));
      });

      const title = $('title').text().replace(/\s*—\s*AnibiPlay\s*$/, '').trim();
      if (!title) return err('detail: hasil kosong');

      return ok(clean({
        slug,
        title,
        url: BASE + '/anime/' + slug,
        cover: $('meta[property="og:image"]').attr('content'),
        description: $('meta[name="description"]').attr('content'),
        genres: $('a[href*="/genre/"]').map((_, a) => text($, a)).get().filter(Boolean).filter((v, i, a) => a.indexOf(v) === i),
        total_episodes: episodes.size,
        episodes: [...episodes.values()].sort((a, b) => a.episode - b.episode),
        note: 'metadata dan daftar episode saja, stream tidak diambil'
      }));
    }
  },

  all: {
    sampleInput: '1',
    run: async (input) => {
      const maxPages = Math.max(Number(input) || 0, 0);
      const seen = new Map();
      let total = 0;
      let fetched = 0;

      for (let page = 1; ; page++) {
        const html = await getHtml(BASE + '/search', { sort: 'rating', page });
        total = totalOf(html) || total;
        fetched = page;
        const items = cards(html);
        if (!items.length) break;
        for (const item of items) seen.set(item.slug, item);
        if ((maxPages && page >= maxPages) || (total && seen.size >= total)) break;
        await sleep(300);
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong');

      return ok({ fetched_pages: fetched, total_catalog: total, total: items.length, items });
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci>');
    console.log(' node scrape.js jadwal');
    console.log(' node scrape.js genre <slug> [--page=1]');
    console.log(' node scrape.js detail <slug atau url anime>');
    console.log(' node scrape.js all <jumlah halaman katalog, 0=semua>');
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
