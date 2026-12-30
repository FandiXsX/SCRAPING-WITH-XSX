/**
ᘎ 𝗡𝗮𝗺𝗲 : Duck.ai All Data
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://duck(.)ai
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const cheerio = require('cheerio');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://duck.ai';
const API = BASE + '/duckchat/v1';
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36';
const HEAD = {
  'user-agent': UA,
  'accept-language': 'id-ID,id;q=0.9',
  referer: BASE + '/',
  origin: BASE
};
const DEFAULT_MODEL = 'gpt-6-luna';

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const request = async (config, tries = 3) => {
  for (let i = 1; ; i++) {
    let res;

    try {
      res = await axios({ timeout: 25000, headers: HEAD, validateStatus: () => true, ...config });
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

const makeJar = () => {
  const jar = new Map();
  return {
    save: (r) => {
      for (const c of r.headers['set-cookie'] || []) {
        const pair = c.split(';')[0];
        const i = pair.indexOf('=');
        if (i > 0) jar.set(pair.slice(0, i), pair.slice(i + 1));
      }
    },
    header: () => [...jar].map(([k, v]) => k + '=' + v).join('; ')
  };
};

const fetchHome = async (jar) => {
  const r = await request({ url: BASE + '/', headers: { ...HEAD, cookie: jar ? jar.header() : undefined } });
  if (jar) jar.save(r);
  if (r.status !== 200) throw new Error('home: HTTP ' + r.status);
  const $ = cheerio.load(String(r.data));
  return {
    $,
    html: String(r.data),
    be: $('html').attr('data-version-tag'),
    sha: $('html').attr('data-version-sha'),
    title: $('title').text().trim(),
    description: $('meta[name="description"]').attr('content'),
    scripts: $('script[src]').map((_, el) => $(el).attr('src')).get()
  };
};

const quoted = (s) => [...String(s || '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);

const parseModels = (js) => {
  const starts = [...js.matchAll(/\{model:"([^"]+)",modelName:"([^"]+)"/g)];
  return starts.map((m, i) => {
    const chunk = js.slice(m.index, Math.min(starts[i + 1] ? starts[i + 1].index : m.index + 1600, m.index + 1600));
    const field = (name) => {
      const x = chunk.match(new RegExp(name + ':"([^"]*)"'));
      return x ? x[1] : undefined;
    };
    const avail = (chunk.match(/availableTo:\[([^\]]*)\]/) || [])[1] || '';
    const tiers = [...avail.matchAll(/ac\.([A-Za-z]+)/g)].map((x) => x[1].toLowerCase());
    return clean({
      model: m[1],
      name: [m[2], field('modelVariant')].filter(Boolean).join(' '),
      short_name: field('modelShortName'),
      created_by: field('createdBy'),
      type: field('modelType'),
      available_to: tiers,
      free: tiers.includes('free'),
      reasoning_effort: quoted((chunk.match(/supportedReasoningEffort:\[([^\]]*)\]/) || [])[1]),
      input_char_limit: Number((chunk.match(/inputCharLimit:([0-9e]+)/) || [])[1]) || undefined,
      image_input: /inputImageSupport:\{isAvailable:!0/.test(chunk) || undefined,
      file_input: /inputFileSupport:\{isAvailable:!0/.test(chunk) || undefined,
      open_source: /isOpenSource:!0/.test(chunk) || undefined,
      encrypted: /isEncrypted:!0/.test(chunk) || undefined,
      tools: quoted((chunk.match(/supportedTools:\[([^\]]*)\]/) || [])[1]),
      cost_rank: Number((chunk.match(/costRank:(\d+)/) || [])[1]) || undefined,
      setting_id: field('settingId')
    });
  });
};

const fetchCapabilities = async (jar) => {
  const r = await request({ url: API + '/capabilities', headers: { ...HEAD, cookie: jar.header(), 'cache-control': 'no-store' } });
  jar.save(r);
  if (r.status !== 200) throw new Error('capabilities: HTTP ' + r.status);
  return r.data;
};

const fetchStatus = async (jar) => {
  const r = await request({
    url: API + '/status',
    headers: { ...HEAD, cookie: jar.header(), 'cache-control': 'no-store', 'x-vqd-accept': '1' }
  });
  jar.save(r);
  if (r.status !== 200) throw new Error('status: HTTP ' + r.status);
  return { data: r.data, challenge: r.headers['x-vqd-hash-1'] };
};

const solveChallenge = async (challenge, be, sha) => {
  if (!challenge) throw new Error('chat: challenge x-vqd-hash-1 kosong');
  let JSDOM;
  let vm;
  let crypto;
  try {
    ({ JSDOM } = require('jsdom'));
    vm = require('vm');
    crypto = require('crypto');
  } catch (e) {
    throw new Error('chat: butuh package jsdom untuk menjalankan challenge Duck.ai, install dulu: npm i jsdom');
  }
  const code = Buffer.from(challenge, 'base64').toString('utf8');
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', {
    url: BASE + '/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    userAgent: UA
  });
  try {
    const iframe = dom.window.document.createElement('iframe');
    iframe.id = 'jsa';
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    iframe.srcdoc = '<!DOCTYPE html>\n<html>\n<head>\n<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\';">\n</head>\n<body></body>\n</html>';
    dom.window.document.body.appendChild(iframe);
    dom.window.__DDG_BE_VERSION__ = be;
    dom.window.__DDG_FE_CHAT_HASH__ = sha;
    try {
      Object.defineProperty(dom.window.navigator, 'userAgent', { get: () => UA });
    } catch (e) {}
    try {
      Object.defineProperty(dom.window.navigator, 'webdriver', { get: () => false });
    } catch (e) {}
    await sleep(250);
    const started = Date.now();
    const result = await vm.runInContext(code, dom.getInternalVMContext(), { timeout: 3000 });
    if (!result || !Array.isArray(result.client_hashes)) throw new Error('chat: hasil challenge tidak valid');
    const stack = new Error().stack.split('\n').slice(1, 6).map((x) => x.trim()).join('\n');
    return Buffer.from(JSON.stringify({
      ...result,
      client_hashes: result.client_hashes.map((x) => crypto.createHash('sha256').update(String(x)).digest('base64')),
      meta: { ...(result.meta || {}), origin: BASE, stack, duration: String(Date.now() - started) }
    })).toString('base64');
  } finally {
    dom.window.close();
  }
};

const parseSse = (raw) => {
  const events = [];
  for (const line of String(raw).split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') continue;
    try {
      events.push(JSON.parse(data));
    } catch (e) {}
  }
  return events;
};

const actions = {
  home: {
    sampleInput: 'all',
    run: async (input) => {
      if (input && String(input).trim() && String(input).trim() !== 'all') return err('home: input harus kosong atau all');
      const jar = makeJar();
      const home = await fetchHome(jar);
      const locales = [...new Set(home.$('link[rel="alternate"][hreflang]').map((_, el) => home.$(el).attr('hreflang')).get().filter(Boolean))];
      return ok(clean({
        title: home.title,
        description: home.description,
        url: BASE + '/',
        version_tag: home.be,
        version_sha: home.sha,
        locales_total: locales.length,
        locales,
        scripts: home.scripts.map((s) => new URL(s, BASE).toString())
      }));
    }
  },

  models: {
    sampleInput: 'all',
    run: async (input) => {
      const tier = String(input || 'all').trim().toLowerCase();
      if (!['all', 'free', 'plus', 'pro', 'internal'].includes(tier)) return err('models: pilihan all, free, plus, pro, internal');
      const jar = makeJar();
      const home = await fetchHome(jar);
      const entry = home.scripts.find((s) => s.includes('entry.duckai.'));
      if (!entry) return err('models: script entry tidak ditemukan di HTML');
      const r = await request({ url: new URL(entry, BASE).toString(), headers: { ...HEAD, cookie: jar.header() } });
      if (r.status !== 200) return err('models: HTTP ' + r.status);
      let items = parseModels(String(r.data));
      if (tier !== 'all') items = items.filter((x) => x.available_to && x.available_to.includes(tier));
      if (!items.length) return err('models: hasil kosong');
      return ok(clean({
        tier,
        total: items.length,
        free_total: items.filter((x) => x.free).length,
        default_model: DEFAULT_MODEL,
        items
      }));
    }
  },

  status: {
    sampleInput: 'all',
    run: async (input) => {
      if (input && String(input).trim() && String(input).trim() !== 'all') return err('status: input harus kosong atau all');
      const jar = makeJar();
      const capabilities = await fetchCapabilities(jar);
      const { data } = await fetchStatus(jar);
      const statusV2 = Number(data.statusV2);
      return ok(clean({
        status: data.status,
        secondary_status: data.secondaryStatus,
        status_v2: Number.isFinite(statusV2) ? statusV2 : undefined,
        chat_available: Number.isFinite(statusV2) ? (statusV2 & 1) === 0 : undefined,
        images_available: Number.isFinite(statusV2) ? (statusV2 & 2) === 0 : undefined,
        voice_available: Number.isFinite(statusV2) ? (statusV2 & 4) === 0 : undefined,
        grant: data.grant || undefined,
        features: data.features,
        access_level: capabilities.accessLevel,
        memory: capabilities.memory,
        flags: capabilities.flags,
        experiment_enrollments: capabilities.experimentEnrollments
      }));
    }
  },

  chat: {
    sampleInput: 'Jawab singkat: 2+2 berapa?',
    run: async (input, flags = {}) => {
      const prompt = String(input || '').trim();
      if (!prompt) return err('chat: prompt kosong');
      const model = String(flags.model || DEFAULT_MODEL).trim();
      if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(model)) return err('chat: model tidak valid');
      const reasoning = String(flags.reasoning || 'none').trim();
      if (!['none', 'low', 'medium', 'high'].includes(reasoning)) return err('chat: reasoning pilihan none, low, medium, high');
      const web = flags.web === true || String(flags.web || '').toLowerCase() === 'true';
      let history = [];
      if (flags.history) {
        try {
          history = JSON.parse(String(flags.history));
        } catch (e) {
          return err('chat: history harus JSON array');
        }
        if (!Array.isArray(history) || history.some((m) => !m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string')) {
          return err('chat: history format [{role:"user"|"assistant",content:"teks"}]');
        }
      }
      const messages = [
        ...history.map((m) => m.role === 'user'
          ? { role: 'user', content: [{ type: 'text', text: m.content }] }
          : { role: 'assistant', content: '', parts: [{ type: 'text', text: m.content }] }),
        { role: 'user', content: [{ type: 'text', text: prompt }] }
      ];
      const startedAt = Date.now();
      const jar = makeJar();
      const home = await fetchHome(jar);
      if (!home.be || !home.sha) return err('chat: versi frontend tidak ditemukan di HTML');
      await fetchCapabilities(jar);
      let lastError = 'chat: gagal';
      for (let attempt = 1; attempt <= 2; attempt++) {
        const { challenge } = await fetchStatus(jar);
        const solved = await solveChallenge(challenge, home.be, home.sha);
        const signals = Buffer.from(JSON.stringify({
          start: startedAt,
          events: [{ name: 'impression', delta: Math.max(0, Date.now() - startedAt) }],
          end: Math.max(0, Date.now() - startedAt)
        })).toString('base64');
        let crypto;
        try {
          crypto = require('crypto');
        } catch (e) {
          crypto = null;
        }
        const r = await request({
          url: API + '/chat',
          method: 'post',
          responseType: 'text',
          headers: {
            ...HEAD,
            cookie: jar.header(),
            'content-type': 'application/json',
            accept: 'text/event-stream',
            'x-vqd-hash-1': solved,
            'x-fe-version': home.be + '-' + home.sha,
            'x-fe-signals': signals,
            'x-duckai-continuation': 'resubmit-context',
            'x-duckai-consent-purposes': 'user-location,image-generation,web-search,url-fetch',
            'x-duckai-tool-approval': 'web-search',
            'x-duckai-response-id': crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now())
          },
          data: {
            model,
            metadata: {},
            messages,
            canUseTools: true,
            reasoningEffort: reasoning,
            canUseApproxLocation: false,
            canDelegateImageGeneration: false,
            canUseWebSearch: web,
            canUploadFiles: false,
            canShowGreeting: false,
            canShowQuestionCards: false
          }
        }, 1);
        jar.save(r);
        if (r.status === 200 && String(r.headers['content-type'] || '').includes('text/event-stream')) {
          const events = parseSse(r.data);
          const answer = events.filter((e) => e.role === 'assistant').map((e) => e.message || '').join('');
          if (!answer && !events.length) return err('chat: response stream kosong');
          const first = events[0] || {};
          return ok(clean({
            id: first.id,
            model: first.model || model,
            prompt,
            answer,
            created: first.created,
            events: events.map((e) => clean(e))
          }));
        }
        let detail = String(r.data || '').slice(0, 300);
        try {
          const parsed = JSON.parse(String(r.data));
          detail = [parsed.type, parsed.message].filter(Boolean).join(': ') || detail;
        } catch (e) {}
        lastError = 'chat: HTTP ' + r.status + (detail ? ' ' + detail : '');
        if (![400, 418].includes(r.status) || attempt === 2) break;
        await sleep(2000);
      }
      return err(lastError);
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node duckai.js home');
    console.log(' node duckai.js models [all|free|plus|pro|internal]');
    console.log(' node duckai.js status');
    console.log(' node duckai.js chat <prompt> [--model=gpt-6-luna] [--reasoning=none] [--web=true]');
    console.log(' node duckai.js test');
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
