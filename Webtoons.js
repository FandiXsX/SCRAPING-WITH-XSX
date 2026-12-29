/**
ᘎ 𝗡𝗮𝗺𝗲 : LINE WEBTOON Indonesia
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Fandi
ᘎ 𝗕𝗮𝘀𝗲 : https://m(.)webtoons(.)com/id
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const axios = require('axios');
const cheerio = require('cheerio');

const creator = 'Fandi';
const source = 'https://whatsapp.com/channel/0029VbBbCjdJZg471ogCu545';
const BASE = 'https://m.webtoons.com/id';
const DESKTOP = 'https://www.webtoons.com/id';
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

const getHtml = async (url) => {
  const r = await axios.get(url, { headers: HEAD, timeout: 30000, validateStatus: () => true, maxRedirects: 5 });
  if (r.status !== 200) throw new Error(url + ': HTTP ' + r.status);
  return { html: r.data, url: r.request && r.request.res ? r.request.res.responseUrl : url };
};

const cards = (html) => {
  const $ = cheerio.load(html);
  const seen = new Map();

  $('a[href*="/list?title_no="]').each((_, a) => {
    const href = $(a).attr('href') || '';
    const m = href.match(/\/id\/([^/]+)\/([^/]+)\/list\?title_no=(\d+)/);
    if (!m || seen.has(m[3])) return;

    const img = $(a).find('img').first();
    const title = text($, $(a).find('.title').first()) || text($, $(a).find('.subj').first()) || img.attr('alt') || '';
    if (!title) return;

    seen.set(m[3], clean({
      title_no: Number(m[3]),
      title,
      genre: m[1],
      slug: m[2],
      url: 'https://m.webtoons.com/id/' + m[1] + '/' + m[2] + '/list?title_no=' + m[3],
      cover: img.attr('src') || img.attr('data-url'),
      author: text($, $(a).find('.author').first()),
      likes: text($, $(a).find('.like_area, .grade_area').first())
    }));
  });

  return [...seen.values()];
};

const searchItem = (x, canvas) => clean({
  title_no: x.titleNo,
  title: x.title,
  slug: x.titleGroupName,
  genre: x.representGenre ? x.representGenre.toLowerCase() : canvas ? 'canvas' : undefined,
  url: BASE + '/' + (canvas ? 'canvas' : String(x.representGenre || '').toLowerCase()) + '/' + x.titleGroupName + '/list?title_no=' + x.titleNo,
  cover: x.thumbnailMobile ? 'https://webtoon-phinf.pstatic.net' + x.thumbnailMobile : undefined,
  authors: [x.writingAuthorName, x.pictureAuthorName].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i),
  reads: x.readCount,
  badges: x.titleBadges,
  last_episode_at: x.lastEpisodeRegisterYmdt ? new Date(x.lastEpisodeRegisterYmdt).toISOString() : undefined
});

const titleNoOf = (input) => {
  const m = String(input || '').match(/title_no=(\d+)/) || String(input || '').match(/^(\d+)$/);
  return m ? m[1] : '';
};

const actions = {
  search: {
    sampleInput: 'lookism',
    run: async (input, flags = {}) => {
      if (!input) return err('kata kunci kosong');

      const type = String(flags.type || 'ALL').toUpperCase();
      if (!['ALL', 'WEBTOON', 'CHALLENGE'].includes(type)) return err('type harus ALL, WEBTOON, atau CHALLENGE');

      const r = await axios.get(BASE + '/search/result', {
        params: { keyword: input, searchType: type, start: 1 },
        headers: { ...HEAD, 'x-requested-with': 'XMLHttpRequest', referer: BASE + '/search' },
        timeout: 30000,
        validateStatus: () => true
      });

      if (r.status !== 200 || !r.data || r.data.success !== true) return err('search: HTTP ' + r.status);

      const result = r.data.result || {};
      const webtoon = result.webtoonResult || { totalCount: 0, titleList: [] };
      const canvas = result.challengeResult || { totalCount: 0, titleList: [] };
      const items = [
        ...(webtoon.titleList || []).map((x) => searchItem(x, false)),
        ...(canvas.titleList || []).map((x) => searchItem(x, true))
      ];

      if (!items.length) return err('search: hasil kosong');

      return ok({ query: input, type, total_webtoon: webtoon.totalCount, total_canvas: canvas.totalCount, items });
    }
  },

  originals: {
    sampleInput: '',
    run: async () => {
      const { html } = await getHtml(BASE + '/originals');
      const items = cards(html);
      if (!items.length) return err('originals: hasil kosong');

      return ok({ total: items.length, items });
    }
  },

  ranking: {
    sampleInput: 'trending',
    run: async (input) => {
      const kind = input || 'trending';
      const { html } = await getHtml(BASE + '/ranking/' + kind);
      const items = cards(html);
      if (!items.length) return err('ranking: hasil kosong');

      return ok({ kind, total: items.length, items });
    }
  },

  detail: {
    sampleInput: '532',
    run: async (input) => {
      const titleNo = titleNoOf(input);
      if (!titleNo) return err('detail: title_no atau url list tidak valid');

      const first = await getHtml(DESKTOP + '/action/x/list?title_no=' + titleNo);
      const $ = cheerio.load(first.html);
      const countText = text($, $('.episode_count').first());
      const totalEpisodes = Number((countText.match(/[\d.]+/) || ['0'])[0].replace(/\./g, '')) || 0;
      const pages = Math.max(Math.ceil(totalEpisodes / 10), 1);
      const episodes = new Map();

      const collect = (html) => {
        const $$ = cheerio.load(html);
        $$('li._episodeItem').each((_, li) => {
          const a = $$(li).find('a.detail_list_link').first();
          const no = Number($$(li).attr('data-episode-no'));
          if (!no || episodes.has(no)) return;
          episodes.set(no, clean({
            episode_no: no,
            title: text($$, $$(li).find('.subj span').first()),
            url: a.attr('href'),
            thumb: $$(li).find('img').first().attr('src'),
            date: text($$, $$(li).find('.date').first()),
            likes: text($$, $$(li).find('.like_area').first()).replace(/^like/, '')
          }));
        });
      };

      collect(first.html);
      const baseUrl = first.url.split('?')[0];
      for (let page = 2; page <= pages; page++) {
        const r = await getHtml(baseUrl + '?title_no=' + titleNo + '&page=' + page);
        collect(r.html);
        await sleep(200);
      }

      const title = text($, $('h1.subj, .info h1, h1').first()) || $('title').text().split('|')[0].trim();
      const list = [...episodes.values()].sort((a, b) => a.episode_no - b.episode_no);
      if (!list.length) return err('detail: episode kosong');

      return ok(clean({
        title_no: Number(titleNo),
        title,
        url: baseUrl + '?title_no=' + titleNo,
        genre: text($, $('.info .genre, h2.genre').first()),
        author: text($, $('.info .author, .author_area').first()),
        summary: text($, $('.info .summary, p.summary').first()),
        total_episodes: totalEpisodes || list.length,
        fetched_episodes: list.length,
        episodes: list
      }));
    }
  },

  chapter: {
    sampleInput: '532 633',
    run: async (input) => {
      const urlMatch = String(input || '').match(/title_no=(\d+).*episode_no=(\d+)/);
      const parts = String(input || '').trim().split(/\s+/);
      const titleNo = urlMatch ? urlMatch[1] : titleNoOf(parts[0]);
      const episodeNo = urlMatch ? urlMatch[2] : parts[1];
      if (!titleNo || !episodeNo) return err('chapter: pakai format <title_no> <episode_no> atau url viewer');

      const url = /^https?:\/\//.test(String(input).trim())
        ? String(input).trim()
        : DESKTOP + '/action/x/ep/viewer?title_no=' + titleNo + '&episode_no=' + episodeNo;
      const r = await getHtml(url);
      const $ = cheerio.load(r.html);
      const pages = $('#_imageList img._images').map((_, img) => $(img).attr('data-url') || $(img).attr('src')).get().filter(Boolean);
      if (!pages.length) return err('chapter: halaman kosong, mungkin episode berbayar atau belum rilis');

      return ok(clean({
        title_no: Number(titleNo),
        episode_no: Number(episodeNo),
        title: $('title').text().trim(),
        url: r.url,
        total_pages: pages.length,
        pages
      }));
    }
  },

  all: {
    sampleInput: '',
    run: async () => {
      const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      const seen = new Map();

      for (const day of days) {
        const { html } = await getHtml(BASE + '/originals/' + day);
        for (const item of cards(html)) {
          if (!seen.has(item.title_no)) seen.set(item.title_no, { ...item, days: [day] });
          else seen.get(item.title_no).days.push(day);
        }
        await sleep(200);
      }

      const items = [...seen.values()];
      if (!items.length) return err('all: hasil kosong');

      return ok({
        total: items.length,
        note: 'semua judul ORIGINAL yang tampil di jadwal harian Senin-Minggu, Canvas tidak termasuk',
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
    console.log(' node scrape.js search <kata kunci> [--type=ALL|WEBTOON|CHALLENGE]');
    console.log(' node scrape.js originals');
    console.log(' node scrape.js ranking [trending|genre]');
    console.log(' node scrape.js detail <title_no atau url list>');
    console.log(' node scrape.js chapter <title_no> <episode_no>');
    console.log(' node scrape.js all');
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
