/**
ᘎ 𝗡𝗮𝗺𝗲 : Pinterest Search Pins Boards Users
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://id(.)pinterest(.)com
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://id.pinterest.com';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9'
};

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));

let session = null;

const getSession = async () => {
  if (session) return session;

  const r = await axios.get(BASE + '/', { headers: HEAD, timeout: 30000, validateStatus: () => true });
  if (r.status !== 200) throw new Error('session: HTTP ' + r.status);

  const version = String(r.data).match(/"appVersion"\s*:\s*"([^"]+)"/);
  const cookies = (r.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
  if (!version) throw new Error('session: appVersion tidak ditemukan');

  session = { version: version[1], cookies };
  return session;
};

const resource = async (name, sourceUrl, handler, options) => {
  const s = await getSession();
  const r = await axios.get(BASE + '/resource/' + name + '/get/', {
    params: { source_url: sourceUrl, data: JSON.stringify({ options, context: {} }) },
    headers: {
      ...HEAD,
      accept: 'application/json',
      cookie: s.cookies,
      referer: BASE + sourceUrl,
      'x-requested-with': 'XMLHttpRequest',
      'x-app-version': s.version,
      'x-pinterest-appstate': 'active',
      'x-pinterest-source-url': sourceUrl,
      'x-pinterest-pws-handler': handler
    },
    timeout: 30000,
    validateStatus: () => true
  });

  const res = r.data && r.data.resource_response;
  if (r.status !== 200 || !res || res.error) {
    throw new Error(name + ': HTTP ' + r.status + ' ' + ((res && res.error && res.error.message) || 'gagal'));
  }

  return res;
};

const user = (u) => u ? clean({
  id: u.id,
  username: u.username,
  name: u.full_name,
  url: u.username ? BASE + '/' + u.username + '/' : undefined,
  avatar: u.image_large_url || u.image_medium_url,
  followers: u.follower_count,
  boards: u.board_count,
  pins: u.pin_count
}) : undefined;

const pin = (x) => clean({
  id: x.id,
  title: x.title || x.grid_title,
  description: x.description,
  url: /^\d+$/.test(String(x.id)) ? BASE + '/pin/' + x.id + '/' : undefined,
  image: x.images && x.images.orig ? x.images.orig.url : undefined,
  width: x.images && x.images.orig ? x.images.orig.width : undefined,
  height: x.images && x.images.orig ? x.images.orig.height : undefined,
  images: x.images ? Object.fromEntries(Object.entries(x.images).map(([k, v]) => [k, v.url])) : undefined,
  domain: x.domain,
  link: x.link || x.original_link,
  dominant_color: x.dominant_color,
  reactions: x.reaction_counts ? Object.values(x.reaction_counts).reduce((a, b) => a + b, 0) : undefined,
  saves: x.repin_count,
  shares: x.share_count,
  annotations: x.pin_join && x.pin_join.visual_annotation,
  is_video: x.is_video,
  pinner: user(x.pinner),
  board: x.board ? clean({
    id: x.board.id,
    name: x.board.name,
    url: x.board.url ? BASE + x.board.url : undefined,
    pins: x.board.pin_count,
    cover: x.board.image_cover_hd_url || x.board.image_cover_url
  }) : undefined,
  created_at: x.created_at
});

const board = (x) => clean({
  id: x.id,
  name: x.name,
  description: x.description,
  url: x.url ? BASE + x.url : undefined,
  pins: x.pin_count,
  sections: x.section_count,
  cover: x.image_cover_hd_url || x.image_cover_url,
  thumbnails: x.pin_thumbnail_urls,
  owner: user(x.owner),
  updated_at: x.board_order_modified_at
});

const searchPage = async (query, scope, bookmark) => {
  const sourceUrl = '/search/' + scope + '/?q=' + encodeURIComponent(query);
  const res = await resource('BaseSearchResource', sourceUrl, 'www/search/[scope].js', {
    query,
    scope,
    bookmarks: [bookmark || '']
  });

  return { results: (res.data && res.data.results) || [], bookmark: res.bookmark || '' };
};

const actions = {
  search: {
    sampleInput: 'lana del rey',
    run: async (input, flags = {}) => {
      if (!input) return err('kata kunci kosong');

      const scope = flags.scope || 'pins';
      if (!['pins', 'boards', 'users'].includes(scope)) return err('scope harus pins, boards, atau users');

      const limit = Math.min(Math.max(Number(flags.limit) || 25, 1), 100);
      const seen = new Map();
      let bookmark = '';
      let pages = 0;

      while (seen.size < limit && pages < 10) {
        const page = await searchPage(input, scope, bookmark);
        pages++;
        if (!page.results.length) break;

        for (const x of page.results) {
          const item = scope === 'pins' ? pin(x) : scope === 'boards' ? board(x) : user(x);
          if (item && item.id && !seen.has(item.id)) seen.set(item.id, item);
        }

        if (!page.bookmark || page.bookmark === bookmark || page.bookmark.startsWith('-end-')) break;
        bookmark = page.bookmark;
        await sleep(300);
      }

      const items = [...seen.values()].slice(0, limit);
      if (!items.length) return err('search: hasil kosong');

      return ok({ query: input, scope, pages, total: items.length, items });
    }
  },

  detail: {
    sampleInput: '678425131402003111',
    run: async (input) => {
      const m = String(input || '').match(/pin\/(\d{10,})/) || String(input || '').match(/^(\d{10,})$/);
      if (!m) return err('detail: id pin numerik atau url pin tidak valid');

      const sourceUrl = '/pin/' + m[1] + '/';
      const res = await resource('PinResource', sourceUrl, 'www/pin/[id].js', {
        id: m[1],
        field_set_key: 'detailed'
      });

      if (!res.data || !res.data.id) return err('detail: hasil kosong');

      return ok(pin(res.data));
    }
  },

  all: {
    sampleInput: 'lana del rey',
    run: async (input, flags = {}) => {
      if (!input) return err('kata kunci kosong');

      const maxPages = Math.min(Math.max(Number(flags.pages) || 5, 1), 50);
      const seen = new Map();
      let bookmark = '';
      let pages = 0;

      while (pages < maxPages) {
        const page = await searchPage(input, 'pins', bookmark);
        pages++;
        if (!page.results.length) break;

        for (const x of page.results) {
          const item = pin(x);
          if (item.id && !seen.has(item.id)) seen.set(item.id, item);
        }

        if (!page.bookmark || page.bookmark === bookmark || page.bookmark.startsWith('-end-')) break;
        bookmark = page.bookmark;
        await sleep(300);
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong');

      return ok({
        query: input,
        pages,
        total: items.length,
        note: 'Pinterest tidak memberi total hasil pencarian, all mengambil pin per halaman bookmark sampai batas pages',
        items
      });
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci> [--scope=pins|boards|users] [--limit=25]');
    console.log(' node scrape.js detail <id pin atau url pin>');
    console.log(' node scrape.js all <kata kunci> [--pages=5]');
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
