/**
ᘎ 𝗡𝗮𝗺𝗲 : Bilibili TV Indonesia Bstation Anime
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://www(.)bilibili(.)tv/id
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const API = 'https://api.bilibili.tv/intl/gateway/web/v2';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9',
  referer: 'https://www.bilibili.tv/id/'
};

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));

const api = async (path, params = {}) => {
  const r = await axios.get(API + path, {
    params: { s_locale: 'id_ID', ...params },
    headers: HEAD,
    timeout: 30000,
    validateStatus: () => true
  });
  if (r.status !== 200 || !r.data || r.data.code !== 0) throw new Error(path + ': HTTP ' + r.status + ' code ' + (r.data && r.data.code));
  return r.data.data;
};

const card = (x) => clean({
  season_id: x.season_id,
  title: x.title,
  url: x.season_id ? 'https://www.bilibili.tv/id/play/' + x.season_id : undefined,
  cover: x.cover,
  views: x.view,
  styles: x.style_list || x.styles,
  index_show: x.index_show,
  rank: x.rank_info ? x.rank_info.rank : undefined,
  badge: x.corner_mark ? x.corner_mark.text : undefined
});

const searchPage = async (keyword, pn, ps = 20) => {
  const d = await api('/search_v2/anime', { keyword, highlight: 1, pn, ps, qid: '', sort: 0, duration_type: 0 });
  return d || { items: [], has_next: false };
};

const idOf = (input) => {
  const m = String(input || '').match(/play\/(\d+)/) || String(input || '').match(/^(\d+)$/);
  return m ? m[1] : '';
};

const actions = {
  search: {
    sampleInput: 'spy',
    run: async (input) => {
      if (!input) return err('kata kunci kosong');

      const d = await searchPage(input, 1);
      const items = (d.items || []).map(card);
      if (!items.length) return err('search: hasil kosong untuk region server ini, katalog Bilibili TV beda per negara');

      return ok({ query: input, total: items.length, has_next: d.has_next, items });
    }
  },

  trending: {
    sampleInput: '',
    run: async () => {
      const d = await api('/home/ogv/trending');
      const items = ((d && d.cards) || []).map(card);
      if (!items.length) return err('trending: hasil kosong untuk region server ini');

      return ok({ total: items.length, items, note: 'katalog mengikuti region IP server, bukan Indonesia' });
    }
  },

  detail: {
    sampleInput: '2118856',
    run: async (input) => {
      const id = idOf(input);
      if (!id) return err('detail: season_id atau url play tidak valid');

      const d = await api('/ogv/play/season_info', { season_id: id });
      const s = d && d.season;
      if (!s) return err('detail: season tidak ditemukan');

      return ok(clean({
        season_id: s.season_id,
        title: s.title,
        origin_name: s.origin_name,
        url: 'https://www.bilibili.tv/id/play/' + s.season_id,
        cover: s.cover || s.vertical_cover || s.horizontal_cover,
        views: s.view,
        type: s.season_type,
        index_show: s.index_show,
        release: s.player_time,
        update_pattern: s.update_pattern,
        pay_policy: s.pay_policy,
        styles: (s.styles || []).map((x) => x.title && x.title.trim()).filter(Boolean),
        description: s.description,
        note: 'metadata publik saja, video premium tidak diambil'
      }));
    }
  },

  episodes: {
    sampleInput: '2118856',
    run: async (input) => {
      const id = idOf(input);
      if (!id) return err('episodes: season_id tidak valid');

      const d = await api('/ogv/play/episodes', { season_id: id });
      const items = [];
      for (const section of (d && d.sections) || []) {
        for (const ep of section.episodes || []) {
          items.push(clean({
            episode_id: ep.episode_id,
            title: ep.title_display || ep.short_title_display,
            long_title: ep.long_title_display,
            url: 'https://www.bilibili.tv/id/play/' + id + '/' + ep.episode_id,
            cover: ep.cover,
            publish_time: ep.publish_time,
            limit: ep.limit,
            limit_text: ep.limit_text
          }));
        }
      }
      if (!items.length) return err('episodes: hasil kosong');

      return ok({ season_id: id, total: items.length, items, note: 'metadata episode saja, stream tidak diambil' });
    }
  },

  all: {
    sampleInput: 'spy',
    run: async (input, flags = {}) => {
      if (!input) return err('all: kata kunci kosong, katalog penuh beda per region jadi all mengambil semua halaman pencarian');

      const maxPages = Math.min(Math.max(Number(flags.pages) || 5, 1), 50);
      const seen = new Map();
      let fetched = 0;

      for (let pn = 1; pn <= maxPages; pn++) {
        const d = await searchPage(input, pn);
        fetched = pn;
        for (const item of (d.items || []).map(card)) seen.set(item.season_id, item);
        if (!d.has_next) break;
        await sleep(300);
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong untuk region server ini');

      return ok({ query: input, fetched_pages: fetched, total: items.length, items });
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci>');
    console.log(' node scrape.js trending');
    console.log(' node scrape.js detail <season_id atau url play>');
    console.log(' node scrape.js episodes <season_id>');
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
