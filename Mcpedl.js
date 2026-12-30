/**
ᘎ 𝗡𝗮𝗺𝗲 : MCPEDL All Data
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://mcpedl(.)com
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const cheerio = require('cheerio');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://mcpedl.com';
const API = 'https://api.mcpedl.com/api';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9',
  accept: 'application/json, text/plain, */*',
  referer: BASE + '/'
};
const TYPES = { 1: 'Add-On', 2: 'World', 3: 'Texture Pack', 4: 'Seed', 5: 'Skin', 6: 'Skin Pack', 7: 'Server', 8: 'ModPE Script', 9: 'Script' };
const SORTS = ['relevance', 'popularity_week', 'popularity_month', 'popularity_all', 'updated_at', 'created_at'];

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

const clean = (v) => {
  if (Array.isArray(v)) return v.map(clean).filter((x) => x !== undefined && x !== null && x !== '' && !(Array.isArray(x) && !x.length) && !(x && typeof x === 'object' && !Object.keys(x).length));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      const c = clean(val);
      if (c !== undefined && c !== null && c !== '' && !(Array.isArray(c) && !c.length) && !(c && typeof c === 'object' && !Object.keys(c).length)) out[k] = c;
    }
    return out;
  }
  return v;
};

const text = (v) => {
  if (!v) return undefined;
  const s = String(v);
  const t = /<[^>]+>|&[a-z]+;|&#\d+;/.test(s) ? cheerio.load(s).text() : s;
  return t.replace(/\s+/g, ' ').trim() || undefined;
};

const num = (v) => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? undefined : n;
};

const pageOf = (flags) => {
  const p = Number(flags.page || 1);
  return Number.isInteger(p) && p > 0 ? p : null;
};

const slugOf = (input) => {
  const s = String(input || '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (!/(^|\.)mcpedl\.com$/i.test(u.hostname)) return null;
      const parts = u.pathname.split('/').filter(Boolean);
      return parts.length ? parts[parts.length - 1] : null;
    } catch (e) {
      return null;
    }
  }
  const parts = s.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  const slug = parts.length ? parts[parts.length - 1] : '';
  return /^[a-z0-9][a-z0-9-]*$/i.test(slug) ? slug : null;
};

const getJson = async (path, params, label) => {
  const r = await request({ url: API + path, params });
  if (r.status !== 200) throw new Error(label + ': HTTP ' + r.status);
  if (!String(r.headers['content-type'] || '').includes('json')) throw new Error(label + ': bukan JSON');
  if (!r.data || typeof r.data !== 'object') throw new Error(label + ': response kosong');
  return r.data;
};

const item = (x) => clean({
  id: x.submission_id || x.id,
  slug: x.slug,
  title: text(x.title),
  type_id: num(x.type_id),
  type: TYPES[x.type_id],
  url: x.slug ? BASE + (Number(x.type_id) === 5 ? '/skins/' : Number(x.type_id) === 7 ? '/servers/' : '/') + x.slug + '/' : undefined,
  summary: text(x.summary || x.short_description),
  image: x.image,
  thumbnail: x.thumbnails && (x.thumbnails.large || x.thumbnails.medium || x.thumbnails.small),
  author: text(x.display_name || x.username || x.user_nicename),
  author_id: num(x.user_id),
  author_username: x.user_nicename,
  author_avatar: x.user_avatar,
  rating: num(x.average_rating),
  download_count: num(x.downloadCount),
  downloads: Array.isArray(x.downloads) ? x.downloads.map(downloadItem) : undefined,
  categories: Array.isArray(x.categories) ? x.categories.map((c) => clean({ name: text(c.name), slug: c.slug })) : undefined,
  tags: Array.isArray(x.tags) ? [...new Set(x.tags.map((t) => text(t.name)).filter(Boolean))] : undefined,
  cf_tags: Array.isArray(x.cf_tags) ? x.cf_tags.map((t) => clean({ name: text(t.name), slug: t.slug, path: t.url })) : undefined,
  created_at: x.created_at,
  updated_at: x.updated_at || x.update_date,
  publish_date: x.publish_date
});

const downloadItem = (x) => clean({
  id: num(x.id) || undefined,
  name: text(x.display_name || x.name || x.filename),
  url: x.file || x.downloadUrl ? new URL(x.file || x.downloadUrl, BASE).toString() : undefined,
  type: num(x.type),
  file_date: x.fileDate,
  file_length: num(x.fileLength)
});

const commentItem = (c) => clean({
  id: c.id,
  text: text(c.text),
  author: text(c.author || (c.user && (c.user.display_name || c.user.username || c.user.user_nicename))),
  author_id: num(c.user_id),
  avatar: c.avatar || (c.user && c.user.avatar),
  rating: num(c.rating) || undefined,
  likes: num(c.likes_count) || undefined,
  created_at: c.created_at,
  replies: Array.isArray(c.children) ? c.children.map(commentItem) : undefined
});

const detailData = (d) => clean({
  id: d.submission_id || d.id,
  version_id: d.submission_version_id,
  slug: d.slug,
  title: text(d.title),
  type_id: num(d.type_id),
  type: TYPES[d.type_id],
  url: BASE + (Number(d.type_id) === 5 ? '/skins/' : Number(d.type_id) === 7 ? '/servers/' : '/') + d.slug + '/',
  summary: text(d.short_description),
  introduction: text(d.introduction),
  description: text(d.description),
  installation: text(d.installation),
  changelog: text(d.changelog),
  image: d.image,
  thumbnail: d.thumbnails && (d.thumbnails.large || d.thumbnails.medium || d.thumbnails.small),
  images: Array.isArray(d.submission_images) ? d.submission_images : undefined,
  videos: Array.isArray(d.submission_videos) ? d.submission_videos : undefined,
  author: d.user ? clean({
    name: text(d.user.display_name || d.user.username || d.user.user_nicename),
    username: d.user.user_nicename,
    avatar: d.user.avatar,
    id: num(d.user_id)
  }) : undefined,
  rating: num(d.average_rating),
  comments_total: num(d.comments_total),
  categories: Array.isArray(d.categories) ? d.categories.map((c) => clean({ name: text(c.name), slug: c.slug })) : undefined,
  tags: Array.isArray(d.tags) ? [...new Set(d.tags.map((t) => text(t.name)).filter(Boolean))] : undefined,
  minecraft_versions: Array.isArray(d.minecraft_versions) ? d.minecraft_versions.map((t) => text(t.name)).filter(Boolean) : undefined,
  resolutions: Array.isArray(d.resolutions) ? d.resolutions.map((t) => text(t.name)).filter(Boolean) : undefined,
  downloads: Array.isArray(d.downloads) ? d.downloads.map(downloadItem) : undefined,
  related: Array.isArray(d.related) ? d.related.map(item) : undefined,
  revisions: Array.isArray(d.revisions) ? d.revisions.map((r) => clean({ id: r.id, version: num(r.version), changelog: text(r.changelog) })) : undefined,
  server_ip: d.server_ip,
  server_port: num(d.port),
  website: d.website_link,
  created_at: d.created_at,
  updated_at: d.updated_at,
  publish_date: d.publish_date,
  update_date: d.update_date
});

const fetchDetail = async (input, label) => {
  const slug = slugOf(input);
  if (!slug) throw new Error(label + ': slug atau URL MCPEDL tidak valid');
  const data = await getJson('/route/slug/' + encodeURIComponent(slug), undefined, label);
  if (!data.data || !data.data.title) throw new Error(label + ': data kosong');
  return data.data;
};

const actions = {
  home: {
    sampleInput: 'all',
    run: async (input) => {
      if (input && String(input).trim() && String(input).trim() !== 'all') return err('home: input harus kosong atau all');
      const data = await getJson('/search/frontpage/v2', undefined, 'home');
      if (!data.shelves) return err('home: shelves kosong');
      const shelves = {};
      let total = 0;
      for (const [shelf, groups] of Object.entries(data.shelves)) {
        shelves[shelf] = {};
        for (const [group, value] of Object.entries(groups || {})) {
          const items = (value.results || []).map(item);
          total += items.length;
          shelves[shelf][group] = clean({
            total: value.meta && num(value.meta.total),
            page: value.meta && num(value.meta.page),
            page_count: value.meta && num(value.meta.page_count),
            items
          });
        }
      }
      if (!total) return err('home: hasil kosong');
      return ok(clean({ total_items: total, shelves }));
    }
  },

  categories: {
    sampleInput: 'all',
    run: async (input) => {
      if (input && String(input).trim() && String(input).trim() !== 'all') return err('categories: input harus kosong atau all');
      const r = await request({ url: BASE + '/' });
      if (r.status !== 200) return err('categories: HTTP ' + r.status);
      const $ = cheerio.load(String(r.data));
      const seen = new Set();
      const items = [];
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const name = $(el).text().replace(/\s+/g, ' ').trim();
        if (!name || !/^\/(addons|maps|skins|texture-packs|scripts|servers)(\/|$)/.test(href)) return;
        const path = href.replace(/^\/+|\/+$/g, '');
        if (!path || seen.has(path)) return;
        seen.add(path);
        items.push({ name, path, url: BASE + '/' + path + '/' });
      });
      if (!items.length) return err('categories: hasil kosong');
      return ok({ total: items.length, items });
    }
  },

  search: {
    sampleInput: 'dragon',
    run: async (input, flags = {}) => {
      const q = String(input || '').trim();
      if (!q) return err('search: kata kunci kosong');
      const page = pageOf(flags);
      if (!page) return err('search: page harus angka positif');
      if (flags.sort && !SORTS.includes(String(flags.sort))) return err('search: sort tidak valid, pilihan: ' + SORTS.join(', '));
      const params = clean({
        q,
        page,
        sort: flags.sort ? String(flags.sort) : undefined,
        type_id: flags.type_id ? String(flags.type_id) : undefined,
        cf_tags: flags.cf_tags ? String(flags.cf_tags) : undefined,
        updated_at: flags.updated_at ? String(flags.updated_at) : undefined,
        author: flags.author ? String(flags.author) : undefined
      });
      const data = await getJson('/search/advanced', params, 'search');
      const items = (data.results || []).map(item);
      if (!items.length) return err('search: hasil kosong');
      const meta = data.meta || {};
      return ok(clean({
        keyword: q,
        total: num(meta.total),
        page: num(meta.page) || page,
        page_size: num(meta.page_size),
        last_page: num(meta.page_count),
        next_page: num(meta.page) && num(meta.page_count) && meta.page < meta.page_count ? meta.page + 1 : undefined,
        items
      }));
    }
  },

  category: {
    sampleInput: 'maps',
    run: async (input, flags = {}) => {
      let path = String(input || '').trim();
      if (!path) return err('category: path kategori kosong, contoh maps atau addons/horror');
      if (/^https?:\/\//i.test(path)) {
        try {
          const u = new URL(path);
          if (!/(^|\.)mcpedl\.com$/i.test(u.hostname)) return err('category: URL bukan MCPEDL');
          path = u.pathname;
        } catch (e) {
          return err('category: URL tidak valid');
        }
      }
      path = path.replace(/^\/+|\/+$/g, '').replace(/\/page\/\d+$/, '');
      if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/i.test(path)) return err('category: path tidak valid, contoh maps atau addons/horror');
      const page = pageOf(flags);
      if (!page) return err('category: page harus angka positif');
      const perPage = Number(flags.per_page || 14);
      if (!Number.isInteger(perPage) || perPage < 1 || perPage > 50) return err('category: per_page harus 1 sampai 50');
      const params = path.includes('/')
        ? { cftag: path, page, per_page: perPage }
        : { slug: path, type: 'category', page, per_page: perPage };
      if (flags.sort) params.sort = String(flags.sort);
      const data = await getJson('/load-submission-by-type-and-slug', params, 'category');
      const items = (data.data || []).map(item);
      if (!items.length) return err('category: hasil kosong untuk ' + path);
      const meta = data.meta || {};
      return ok(clean({
        category: path,
        title: text(meta.filterTitle),
        total: num(meta.total),
        page: num(meta.current_page) || page,
        per_page: num(meta.per_page) || perPage,
        last_page: num(meta.last_page),
        next_page: num(meta.current_page) && num(meta.last_page) && meta.current_page < meta.last_page ? meta.current_page + 1 : undefined,
        items
      }));
    }
  },

  detail: {
    needs: ['search'],
    sampleInput: (c) => c.search.data.items[0].url,
    run: async (input) => {
      if (!String(input || '').trim()) return err('detail: slug atau URL kosong');
      const d = await fetchDetail(input, 'detail');
      return ok(detailData(d));
    }
  },

  download: {
    needs: ['detail'],
    sampleInput: (c) => c.detail.data.url,
    run: async (input) => {
      if (!String(input || '').trim()) return err('download: slug atau URL kosong');
      const d = await fetchDetail(input, 'download');
      const downloads = (d.downloads || []).map(downloadItem).filter((x) => x.url);
      if (!downloads.length) return err('download: link download kosong');
      return ok(clean({ title: text(d.title), slug: d.slug, url: detailData(d).url, total: downloads.length, downloads }));
    }
  },

  comments: {
    needs: ['detail'],
    allowEmpty: true,
    sampleInput: (c) => c.detail.data.url,
    run: async (input, flags = {}) => {
      if (!String(input || '').trim()) return err('comments: slug atau URL kosong');
      const page = pageOf(flags);
      if (!page) return err('comments: page harus angka positif');
      const d = await fetchDetail(input, 'comments');
      const id = d.submission_id || d.id;
      const data = await getJson('/submission/' + encodeURIComponent(id) + '/comments', { page }, 'comments');
      const items = (data.data || []).map(commentItem);
      const meta = data.meta || {};
      const total = Array.isArray(meta.total) ? num(meta.total[0]) : num(meta.total);
      return ok(clean({
        title: text(d.title),
        slug: d.slug,
        total,
        page: num(meta.current_page) || page,
        per_page: num(meta.per_page),
        last_page: num(meta.last_page),
        next_page: num(meta.current_page) && num(meta.last_page) && meta.current_page < meta.last_page ? meta.current_page + 1 : undefined,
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
    console.log(' node mcpedl.js home');
    console.log(' node mcpedl.js categories');
    console.log(' node mcpedl.js search <kata kunci> [--page=1] [--sort=relevance] [--type_id=1] [--cf_tags=addons/horror]');
    console.log(' node mcpedl.js category <path> [--page=1] [--per_page=14]');
    console.log(' node mcpedl.js detail <slug|url>');
    console.log(' node mcpedl.js download <slug|url>');
    console.log(' node mcpedl.js comments <slug|url> [--page=1]');
    console.log(' node mcpedl.js test');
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
