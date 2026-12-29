/**
ᘎ 𝗡𝗮𝗺𝗲 : Crunchyroll Anime Catalog Metadata
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://www(.)crunchyroll(.)com
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const API = 'https://beta-api.crunchyroll.com';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  referer: 'https://www.crunchyroll.com/'
};

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));

let tokenCache = { value: '', expires: 0 };

const token = async () => {
  if (tokenCache.value && Date.now() < tokenCache.expires) return tokenCache.value;

  const r = await axios.post(API + '/auth/v1/token', 'grant_type=client_id', {
    headers: { ...HEAD, authorization: 'Basic Y3Jfd2ViOg==', 'content-type': 'application/x-www-form-urlencoded' },
    timeout: 30000,
    validateStatus: () => true
  });

  if (r.status !== 200 || !r.data.access_token) throw new Error('token anonim: HTTP ' + r.status);
  tokenCache = { value: r.data.access_token, expires: Date.now() + (r.data.expires_in - 60) * 1000 };
  return tokenCache.value;
};

const api = async (path, params = {}) => {
  const r = await axios.get(API + path, {
    params: { locale: 'en-US', ...params },
    headers: { ...HEAD, authorization: 'Bearer ' + await token() },
    timeout: 30000,
    validateStatus: () => true
  });
  if (r.status !== 200) throw new Error(path + ': HTTP ' + r.status);
  return r.data;
};

const poster = (images) => {
  if (!images) return undefined;
  const group = images.poster_tall || images.poster_wide || images.thumbnail;
  if (!group || !group[0] || !group[0][0]) return undefined;
  const sorted = [...group[0]].sort((a, b) => (b.width || 0) - (a.width || 0));
  return sorted[0].source;
};

const seriesItem = (x) => {
  const meta = x.series_metadata || {};
  return clean({
    id: x.id,
    title: x.title,
    slug: x.slug_title || x.slug,
    url: 'https://www.crunchyroll.com/series/' + x.id + '/' + (x.slug_title || ''),
    description: x.description,
    cover: poster(x.images),
    episode_count: meta.episode_count ?? x.episode_count,
    season_count: meta.season_count ?? x.season_count,
    launch_year: meta.series_launch_year,
    audio_locales: meta.audio_locales,
    subtitle_locales: meta.subtitle_locales,
    maturity: meta.maturity_ratings || x.maturity_ratings,
    is_subbed: meta.is_subbed ?? x.is_subbed,
    is_dubbed: meta.is_dubbed ?? x.is_dubbed,
    is_simulcast: meta.is_simulcast,
    availability: meta.availability_status
  });
};

const episodeItem = (x) => clean({
  id: x.id,
  title: x.title,
  episode_number: x.episode_number,
  season_number: x.season_number,
  url: 'https://www.crunchyroll.com/watch/' + x.id + '/' + (x.slug_title || ''),
  description: x.description,
  thumb: poster(x.images),
  duration_minutes: x.duration_ms ? Math.round(x.duration_ms / 60000) : undefined,
  air_date: x.episode_air_date,
  audio_locale: x.audio_locale,
  subtitle_locales: x.subtitle_locales,
  is_premium_only: x.is_premium_only,
  availability: x.availability_status
});

const idOf = (input) => {
  const m = String(input || '').match(/series\/([A-Z0-9]+)/i) || String(input || '').match(/^([A-Z0-9]{6,})$/i);
  return m ? m[1].toUpperCase() : '';
};

const actions = {
  search: {
    sampleInput: 'naruto',
    run: async (input) => {
      if (!input) return err('kata kunci kosong');

      const d = await api('/content/v2/discover/search', { q: input, n: 20 });
      const items = [];
      for (const section of d.data || []) {
        for (const x of section.items || []) {
          if (x.type === 'series' || x.series_metadata) items.push({ ...seriesItem(x), section: section.type });
        }
      }
      const unique = [...new Map(items.map((x) => [x.id, x])).values()];
      if (!unique.length) return err('search: hasil kosong');

      return ok({ query: input, total: unique.length, items: unique });
    }
  },

  browse: {
    sampleInput: '',
    run: async (input, flags = {}) => {
      const limit = Math.min(Math.max(Number(flags.limit) || 20, 1), 100);
      const page = Math.max(Number(flags.page) || 1, 1);
      const d = await api('/content/v2/discover/browse', { n: limit, start: (page - 1) * limit, sort_by: 'alphabetical' });
      const items = (d.data || []).map(seriesItem);
      if (!items.length) return err('browse: hasil kosong');

      return ok({ page, limit, total: d.total, items });
    }
  },

  detail: {
    sampleInput: 'GY9PJ5KWR',
    run: async (input) => {
      const id = idOf(input);
      if (!id) return err('detail: series_id atau url series tidak valid');

      const d = await api('/content/v2/cms/series/' + id);
      const x = (d.data || [])[0];
      if (!x) return err('detail: series tidak ditemukan');

      const seasons = await api('/content/v2/cms/series/' + id + '/seasons');
      return ok({
        ...seriesItem(x),
        seasons: (seasons.data || []).map((s) => clean({
          id: s.id,
          title: s.title,
          season_number: s.season_number,
          episode_count: s.episode_count,
          is_complete: s.is_complete,
          audio_locale: s.audio_locale
        })),
        note: 'metadata publik saja, video premium tidak diambil'
      });
    }
  },

  episodes: {
    sampleInput: 'G6195GE7Y',
    run: async (input) => {
      const id = idOf(input);
      if (!id) return err('episodes: season_id tidak valid');

      const d = await api('/content/v2/cms/seasons/' + id + '/episodes');
      const items = (d.data || []).map(episodeItem);
      if (!items.length) return err('episodes: hasil kosong');

      return ok({ season_id: id, total: d.total || items.length, items, note: 'metadata episode saja, stream premium tidak diambil' });
    }
  },

  all: {
    sampleInput: '1',
    run: async (input) => {
      const maxPages = Math.max(Number(input) || 0, 0);
      const limit = 100;
      const seen = new Map();
      let total = 0;
      let fetched = 0;

      for (let page = 1; ; page++) {
        const d = await api('/content/v2/discover/browse', { n: limit, start: (page - 1) * limit, sort_by: 'alphabetical' });
        total = d.total || total;
        fetched = page;
        const items = (d.data || []).map(seriesItem);
        if (!items.length) break;
        for (const item of items) seen.set(item.id, item);
        if ((maxPages && page >= maxPages) || seen.size >= total) break;
        await sleep(300);
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong');

      return ok({ fetched_pages: fetched, total_catalog: total, total: items.length, items, note: 'katalog metadata publik region token anonim, video premium tidak diambil' });
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci>');
    console.log(' node scrape.js browse [--page=1] [--limit=20]');
    console.log(' node scrape.js detail <series_id atau url series>');
    console.log(' node scrape.js episodes <season_id>');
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
