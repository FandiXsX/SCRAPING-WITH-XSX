/**
ᘎ 𝗡𝗮𝗺𝗲 : Template Viral All Data
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://templateviral(.)web(.)id
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const crypto = require('crypto');
const zlib = require('zlib');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://templateviral.web.id';
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9',
  referer: BASE + '/',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin'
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

let cookie = '';
let priming = null;

const prime = async (force = false) => {
  if (cookie && !force) return cookie;
  if (priming && !force) return priming;

  priming = (async () => {
    const r = await request({
      url: BASE + '/api/watermark/key',
      responseType: 'text',
      headers: { ...HEAD, 'x-tv-proto': '2' }
    });

    if (r.status !== 200) throw new Error('prime: HTTP ' + r.status);

    const setCookie = r.headers['set-cookie'];
    cookie = setCookie && setCookie[0] ? setCookie[0].split(';')[0] : '';
    if (!cookie) throw new Error('prime: cookie kosong');

    return cookie;
  })();

  try {
    return await priming;
  } finally {
    priming = null;
  }
};

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

const hkdfExpand = (prk, info, len) => {
  const out = [];
  let t = Buffer.alloc(0);

  for (let i = 1; Buffer.concat(out).length < len; i++) {
    t = hmac(prk, Buffer.concat([t, info, Buffer.from([i])]));
    out.push(t);
  }

  return Buffer.concat(out).subarray(0, len);
};

const labeledExtract = (salt, label, ikm, suiteId) => {
  const labeled = Buffer.concat([Buffer.from('HPKE-v1'), suiteId, Buffer.from(label), ikm]);
  return hmac(salt.length ? salt : Buffer.alloc(32), labeled);
};

const labeledExpand = (prk, label, info, len, suiteId) => {
  const size = Buffer.from([(len >> 8) & 255, len & 255]);
  const labeled = Buffer.concat([size, Buffer.from('HPKE-v1'), suiteId, Buffer.from(label), info]);
  return hkdfExpand(prk, labeled, len);
};

let client = null;

const getClient = () => {
  if (client) return client;

  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = pair.publicKey.export({ format: 'jwk' });

  client = {
    privateKey: pair.privateKey,
    publicId: jwk.x + '.' + jwk.y,
    publicRaw: Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])
  };

  return client;
};

const hpkeOpen = (enc, ct, aad) => {
  const me = getClient();
  const kemSuite = Buffer.concat([Buffer.from('KEM'), Buffer.from([0, 16])]);
  const senderKey = crypto.createPublicKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: enc.subarray(1, 33).toString('base64url'),
      y: enc.subarray(33, 65).toString('base64url')
    },
    format: 'jwk'
  });
  const dh = crypto.diffieHellman({ privateKey: me.privateKey, publicKey: senderKey });
  const eaePrk = labeledExtract(Buffer.alloc(0), 'eae_prk', dh, kemSuite);
  const shared = labeledExpand(eaePrk, 'shared_secret', Buffer.concat([enc, me.publicRaw]), 32, kemSuite);
  const suite = Buffer.concat([Buffer.from('HPKE'), Buffer.from([0, 16, 0, 1, 0, 2])]);
  const pskIdHash = labeledExtract(Buffer.alloc(0), 'psk_id_hash', Buffer.alloc(0), suite);
  const infoHash = labeledExtract(Buffer.alloc(0), 'info_hash', Buffer.from('TemplateViral private JSON v2'), suite);
  const ctx = Buffer.concat([Buffer.from([0]), pskIdHash, infoHash]);
  const secret = labeledExtract(shared, 'secret', Buffer.alloc(0), suite);
  const key = labeledExpand(secret, 'key', ctx, 32, suite);
  const nonce = labeledExpand(secret, 'base_nonce', ctx, 12, suite);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce);

  decipher.setAAD(aad);
  decipher.setAuthTag(ct.subarray(ct.length - 16));

  return Buffer.concat([decipher.update(ct.subarray(0, ct.length - 16)), decipher.final()]);
};

const api = async (path) => {
  const me = getClient();
  const url = new URL(path, BASE);

  if (url.pathname === '/api/templates') url.searchParams.set('_tv', '2');

  const target = url.pathname + url.search;

  for (let attempt = 1; attempt <= 2; attempt++) {
    await prime(attempt > 1);

    const requestId = crypto.randomUUID();
    const aad = [requestId, 'GET', target, me.publicId].join('|');
    const r = await request({
      url: BASE + target,
      responseType: 'arraybuffer',
      headers: {
        ...HEAD,
        cookie,
        'x-tv-proto': '2',
        'x-tv-reply': me.publicId,
        'x-tv-request': requestId,
        'x-tv-compress': 'gzip'
      }
    });
    const type = String(r.headers['content-type'] || '').split(';')[0];

    if (r.status === 403 && !type && attempt === 1) continue;
    if (type !== 'application/octet-stream') throw new Error('api: HTTP ' + r.status);

    const buf = Buffer.from(r.data);
    if (buf.length <= 65) throw new Error('api: response kosong');

    let plain = hpkeOpen(buf.subarray(0, 65), buf.subarray(65), Buffer.from(aad + '|' + r.status));
    if (plain[0] === 31 && plain[1] === 139) plain = zlib.gunzipSync(plain);

    const json = JSON.parse(plain.toString());
    if (r.status !== 200) throw new Error('api: HTTP ' + r.status + ' ' + (json.error || 'gagal'));

    return json;
  }

  throw new Error('api: HTTP 403');
};

const enrich = (item) => {
  const out = { ...item, url: BASE + '/t/' + item.id };

  out.cover = BASE + '/api/t/' + item.id + '/cover.webp' + (item.preview_v ? '?v=' + encodeURIComponent(item.preview_v) : '');

  if (item.preview) {
    const q = new URLSearchParams();
    if (item.preview_av1) q.set('av1', '1');
    if (item.preview_v) q.set('v', item.preview_v);
    out.preview_url = BASE + '/api/t/' + item.id + '/preview.mp4' + (q.toString() ? '?' + q.toString() : '');
  }

  if (Array.isArray(item.related)) out.related = item.related.map(enrich);

  return out;
};

const templates = async (params) => {
  const q = new URLSearchParams({ kind: 'all', limit: '60', ...params });
  const json = await api('/api/templates?' + q.toString());

  if (!Array.isArray(json.items)) throw new Error('templates: items kosong');

  return json;
};

const actions = {
  search: {
    sampleInput: 'Pak Ko Di',
    run: async (input, flags = {}) => {
      if (!input) return err('kata kunci kosong');

      const params = { q: input };
      if (flags.app) params.app = String(flags.app);

      const json = await templates(params);
      if (!json.items.length) return err('search: hasil kosong');

      return ok({ total: json.items.length, next: json.next, counts: json.counts, items: json.items.map(enrich) });
    }
  },

  detail: {
    needs: ['search'],
    sampleInput: (c) => c.search.data.items[0].url,
    run: async (input) => {
      const text = String(input || '').trim();
      const match = text.match(/\/t\/(\d+)/) || text.match(/^(\d+)$/);

      if (!match) return err('id atau url template tidak valid');

      const json = await api('/api/t/' + match[1]);
      if (!json.id) return err('detail: kosong');

      return ok(enrich(json));
    }
  },

  all: {
    sampleInput: '1',
    run: async (input, flags = {}) => {
      const pages = Number(input);

      if (!Number.isInteger(pages) || pages < 0) return err('jumlah halaman harus angka, 0 untuk semua');

      const seed = flags.seed ? String(flags.seed) : String((Math.floor(Date.now() / 36e5) * 16 + Math.floor(Math.random() * 16)) % 2 ** 31);
      const seen = new Set();
      const items = [];
      let offset = null;
      let next = null;
      let counts = null;
      let fetched = 0;

      while (pages === 0 || fetched < pages) {
        const params = { seed };
        if (offset) params.offset = String(offset);
        if (flags.app) params.app = String(flags.app);
        if (flags.q) params.q = String(flags.q);
        if (flags.slots) params.slots = String(flags.slots);
        if (flags.ratio) params.ratio = String(flags.ratio);

        const json = await templates(params);
        fetched++;
        counts = json.counts;
        next = json.next;

        for (const item of json.items) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          items.push(enrich(item));
        }

        if (!next || !json.items.length || next === offset) break;

        offset = next;
        if (pages === 0 || fetched < pages) await sleep(300);
      }

      if (!items.length) return err('all: hasil kosong');

      return ok({ total: items.length, pages: fetched, next, counts, items });
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js search <kata kunci>');
    console.log(' node scrape.js detail <id atau url>');
    console.log(' node scrape.js all <jumlah halaman, 0=semua> [--app=capcut]');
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
