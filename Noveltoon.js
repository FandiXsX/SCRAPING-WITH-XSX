/**
ᘎ 𝗡𝗮𝗺𝗲 : NovelToon Indonesia Novel Chat Story Cerpen
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://noveltoon(.)mobi/id
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const cheerio = require('cheerio');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://noveltoon.mobi/id';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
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
  return { html: r.data, url: r.request && r.request.res ? r.request.res.responseUrl : url };
};

const cards = (html) => {
  const $ = cheerio.load(html);
  const seen = new Map();

  $('a[href*="content_id="]').each((_, a) => {
    const href = $(a).attr('href') || '';
    const m = href.match(/\/id\/([^/?]+)\?content_id=(\d+)/);
    if (!m || seen.has(m[2])) return;

    const img = $(a).find('img').first();
    const title = text($, $(a).find('p').first()) || img.attr('alt') || text($, a);
    if (!title || title.length > 200) return;

    seen.set(m[2], clean({
      content_id: Number(m[2]),
      title,
      slug: m[1],
      url: BASE + '/' + m[1] + '?content_id=' + m[2],
      cover: img.attr('data-src') || img.attr('src')
    }));
  });

  return [...seen.values()];
};

const idOf = (input) => {
  const m = String(input || '').match(/content_id=(\d+)/) || String(input || '').match(/detail\/(\d+)/) || String(input || '').match(/^(\d+)$/);
  return m ? m[1] : '';
};

const actions = {
  search: {
    sampleInput: 'aisha',
    run: async (input) => {
      if (!input) return err('kata kunci kosong');

      const { html } = await getHtml(BASE + '/search', { word: input });
      const items = cards(html);
      if (!items.length) return err('search: hasil kosong');

      return ok({ query: input, total: items.length, items });
    }
  },

  list: {
    sampleInput: '',
    run: async (input, flags = {}) => {
      const page = Math.max(Number(flags.page) || 1, 1);
      const { html } = await getHtml(BASE + '/book/list', { page });
      const items = cards(html);
      if (!items.length) return err('list: hasil kosong');

      return ok({ page, total: items.length, items });
    }
  },

  genre: {
    sampleInput: 'novel',
    run: async (input, flags = {}) => {
      const kind = input || 'novel';
      if (!['novel', 'chatstory', 'shortstory', 'audio'].includes(kind)) return err('genre harus novel, chatstory, shortstory, atau audio');

      const page = Math.max(Number(flags.page) || 1, 1);
      const { html } = await getHtml(BASE + '/genre/' + kind, { page });
      const items = cards(html);
      if (!items.length) return err('genre: hasil kosong');

      return ok({ genre: kind, page, total: items.length, items });
    }
  },

  detail: {
    sampleInput: '1451877',
    run: async (input) => {
      const id = idOf(input);
      if (!id) return err('detail: content_id atau url tidak valid');

      const { html, url } = await getHtml(BASE + '/detail/' + id);
      const $ = cheerio.load(html);
      const episodes = new Map();

      $('a[href*="/watch/' + id + '/"]').each((_, a) => {
        const href = $(a).attr('href') || '';
        const m = href.match(/watch\/\d+\/(\d+)/);
        if (!m || episodes.has(m[1])) return;
        const label = text($, a);
        const num = label.match(/^(\d+)\s*(.*)$/);
        episodes.set(m[1], clean({
          episode_id: Number(m[1]),
          number: num ? Number(num[1]) : undefined,
          title: num ? num[2] : label,
          url: BASE + '/watch/' + id + '/' + m[1]
        }));
      });

      const totalText = text($, $('.episodes-total').first());
      const total = Number((totalText.match(/\d+/) || ['0'])[0]) || episodes.size;
      const title = $('title').text().replace(/\s*(Novel|Chat Story|Cerpen)?\s*-\s*NovelToon\s*$/, '').trim();
      if (!title) return err('detail: hasil kosong');

      return ok(clean({
        content_id: Number(id),
        title,
        url,
        cover: $('meta[property="og:image"]').attr('content'),
        description: $('meta[name="description"]').attr('content'),
        tags: $('a[href*="/genre/tags/"]').map((_, a) => text($, a)).get().filter(Boolean),
        total_episodes: total,
        fetched_episodes: episodes.size,
        note: episodes.size < total ? 'halaman detail hanya menampilkan sebagian episode, sisanya di aplikasi' : undefined,
        episodes: [...episodes.values()]
      }));
    }
  },

  chapter: {
    sampleInput: '1451877 4841619',
    run: async (input) => {
      const urlMatch = String(input || '').match(/watch\/(\d+)\/(\d+)/);
      const parts = String(input || '').trim().split(/\s+/);
      const contentId = urlMatch ? urlMatch[1] : idOf(parts[0]);
      const episodeId = urlMatch ? urlMatch[2] : parts[1];
      if (!contentId || !episodeId) return err('chapter: pakai format <content_id> <episode_id> atau url watch');

      const { html, url } = await getHtml(BASE + '/watch/' + contentId + '/' + episodeId);
      const $ = cheerio.load(html);
      const content = $('.watch-content').first();
      content.find('script, style, ins').remove();
      const body = content.text().replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
      if (!body) return err('chapter: isi kosong, mungkin episode berbayar');

      return ok(clean({
        content_id: Number(contentId),
        episode_id: Number(episodeId),
        title: $('title').text().replace(/\s*-\s*NovelToon\s*$/, '').trim(),
        url,
        cover: $('meta[property="og:image"]').attr('content'),
        characters: body.length,
        content: body
      }));
    }
  },

  all: {
    sampleInput: '1',
    run: async (input, flags = {}) => {
      const maxPages = Math.max(Number(input) || 0, 0);
      const kind = flags.genre || 'novel';
      const seen = new Map();
      let fetched = 0;

      for (let page = 1; ; page++) {
        let html;
        try {
          html = (await getHtml(BASE + '/genre/' + kind, { page })).html;
        } catch (e) {
          if (page === 1) throw e;
          break;
        }

        const items = cards(html);
        fetched = page;
        if (!items.length) break;

        let added = 0;
        for (const item of items) {
          if (!seen.has(item.content_id)) {
            seen.set(item.content_id, item);
            added++;
          }
        }

        if (!added || (maxPages && page >= maxPages)) break;
        await sleep(300);
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong');

      return ok({ genre: kind, fetched_pages: fetched, total: items.length, items });
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci>');
    console.log(' node scrape.js list [--page=1]');
    console.log(' node scrape.js genre [novel|chatstory|shortstory|audio] [--page=1]');
    console.log(' node scrape.js detail <content_id atau url>');
    console.log(' node scrape.js chapter <content_id> <episode_id>');
    console.log(' node scrape.js all <jumlah halaman genre novel, 0=semua>');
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
