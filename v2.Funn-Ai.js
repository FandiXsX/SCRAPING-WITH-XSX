/**
ᘎ 𝗡𝗮𝗺𝗲 : V2Fun Gallery 3D
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://v2fun(.)ai
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://v2fun.ai';
const API = 'https://api.prod.v2fun.ai';
const OSS = 'https://external-v2fun-data-hk-1.oss-accelerate.aliyuncs.com/';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9',
  referer: BASE + '/gallery/discover'
};

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));

const get = async (path, params = {}) => {
  const r = await axios.get(API + path, { params, headers: HEAD, timeout: 30000, validateStatus: () => true });
  if (r.status !== 200 || !r.data || r.data.success !== true) {
    throw new Error(path + ': HTTP ' + r.status + ' ' + ((r.data && r.data.message) || 'gagal'));
  }
  return r.data.result;
};

const media = (p) => {
  if (!p) return '';
  return /^https?:\/\//.test(p) ? p : OSS + String(p).replace(/^\/+/, '');
};

const item = (x) => clean({
  id: x.id,
  group_id: x.groupId,
  name: x.name,
  url: BASE + '/gallery/discover/' + x.id,
  thumb: media(x.thumb),
  textured_thumb: media(x.texturedThumb),
  clay_thumb: media(x.clayThumb),
  video: media(x.video),
  share_image: media(x.shareImage),
  reference_image: media(x.referenceImage),
  prompt: x.prompt,
  description: x.description,
  generation_type: x.generationType,
  type: x.type,
  bind_state: x.bindState,
  license: x.license,
  model: x.model,
  quality: x.quality,
  file_size: x.fileSize,
  vertex_number: x.vertexNumber,
  face_number: x.faceNumber,
  tag_ids: x.tagIds,
  views: x.viewCount,
  likes: x.likeCount,
  shares: x.shareCount,
  collects: x.collectCount,
  comments: x.commentCount,
  author: x.author ? clean({ id: x.author.id, name: x.author.nickName, avatar: media(x.author.avatar) }) : undefined,
  created_at: x.createTime,
  approved_at: x.rovedTime
});

const page = async (pageNo, pageSize, flags = {}) => {
  const sort = flags.sort || 'latest';
  if (!['latest', 'like'].includes(sort)) throw new Error('sort harus latest atau like');

  const params = { sortType: sort, pageNo, pageSize };
  if (flags.tag) params.tagId = String(flags.tag);
  if (flags.type !== undefined && flags.type !== true) params.type = String(flags.type);

  return get('/asset/external/public/page', params);
};

const actions = {
  list: {
    sampleInput: 'latest',
    run: async (input, flags = {}) => {
      const sort = input && input !== 'latest' ? input : (flags.sort || 'latest');
      const pageNo = Math.max(Number(flags.page) || 1, 1);
      const limit = Math.min(Math.max(Number(flags.limit) || 30, 1), 100);
      const r = await page(pageNo, limit, { ...flags, sort });
      const items = (r.records || []).map(item);

      if (!items.length) return err('list: hasil kosong');

      return ok({ sort, page: r.current, pages: r.pages, total: r.total, items });
    }
  },

  tags: {
    sampleInput: '',
    run: async () => {
      const r = await get('/asset/external/tag/list');
      const items = (Array.isArray(r) ? r : []).map((t) => clean({
        id: t.id,
        name: t.name,
        description: t.description,
        asset_type: t.assetType,
        elite: t.elite,
        sort: t.sortNum
      }));

      if (!items.length) return err('tags: hasil kosong');

      return ok({ total: items.length, items });
    }
  },

  detail: {
    needs: ['list'],
    sampleInput: (c) => c.list.data.items[0].url,
    run: async (input) => {
      const m = String(input || '').match(/(\d{10,})/);
      if (!m) return err('detail: id atau url discover tidak valid');

      const r = await get('/asset/external/public/detail', { assetId: m[1], lan: 'en' });
      if (!r || !r.id) return err('detail: hasil kosong');

      return ok(clean({
        ...item(r),
        reference_images: (r.referenceImages || []).map(media),
        view_images: (r.viewImages || []).map(media),
        motion_path: media(r.motionPath),
        fps: r.fps,
        seo: r.seo ? clean({ title: r.seo.seoTitle || r.seo.metaTitle, description: r.seo.metaDescription, keywords: r.seo.metaKeywords }) : undefined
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

      for (let pageNo = 1; ; pageNo++) {
        const r = await page(pageNo, 100, flags);
        total = r.total;
        pages = r.pages;
        fetched = pageNo;

        for (const x of (r.records || [])) if (x.id && !seen.has(x.id)) seen.set(x.id, item(x));
        if (pageNo >= pages || (maxPages && pageNo >= maxPages)) break;
        await sleep(300);
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong');

      return ok({ sort: flags.sort || 'latest', total, pages, fetched_pages: fetched, count: items.length, items });
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js list [latest|like] [--page=1] [--limit=30] [--tag=<tagId>] [--type=<angka>]');
    console.log(' node scrape.js tags');
    console.log(' node scrape.js detail <id atau url discover>');
    console.log(' node scrape.js all <jumlah halaman, 0=semua> [--sort=latest] [--tag=<tagId>]');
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
