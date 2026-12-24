// Requests page: shows the approved items, takes new ones and votes.
// Everything visitors wrote goes in through textContent, never as HTML.
(() => {
  'use strict';
  const API = 'https://ybyslehjzkkfeglzjodb.supabase.co/functions/v1/requests';
  const lang = document.documentElement.lang === 'tr' ? 'tr' : 'en';
  const other = lang === 'tr' ? 'en' : 'tr';
  const T = {
    en: {
      todo: 'In production', todoNote: "What we're working on, and what's next.",
      open: 'Waiting for light', openNote: 'Give your light to the ones you want too. Every vote makes them brighter.',
      next: 'Up next', yourIdea: 'Your idea', yourName: 'Your name', pause: 'Pause the credits', play: 'Play the credits',
      planned: 'Planned', in_progress: 'In progress', build: n => `Build ${n}`,
      want: 'Add light', wanted: 'Lit by you', by: n => `An idea by ${n}`, byUser: 'An idea by a Lumen user', more: 'Show more',
      empty: 'No open requests right now. Yours can be the first.',
      down: "Requests can't be loaded right now.", retry: 'Try again',
      sent: 'Thank you.', sentNote: "Your request will appear here once it's approved. When it's added, it joins the credits.", another: 'Send another',
      sending: 'Sending…', send: 'Send', light: 'Switch to light appearance', dark: 'Switch to dark appearance',
      errors: {
        title_required: "Write what you'd like first.", email_invalid: 'Check the email address, or leave it empty.',
        too_many: "New requests can't be taken right now. Please try again tomorrow.", other: "Your request couldn't be sent. Please try again.",
      },
    },
    tr: {
      todo: 'Yapım aşamasında', todoNote: 'Üzerinde çalıştıklarımız ve sıradakiler.',
      open: 'Işık bekleyenler', openNote: 'Senin de istediklerine ışık ver. Oy geldikçe daha çok parlıyorlar.',
      next: 'Sıradaki', yourIdea: 'Senin fikrin', yourName: 'Senin adın', pause: 'Jeneriği duraklat', play: 'Jeneriği oynat',
      planned: 'Planlandı', in_progress: 'Yapılıyor', build: n => `Build ${n}`,
      want: 'Işık ver', wanted: 'Işık verdin', by: n => `Bir ${n} fikri`, byUser: 'Bir Lumen kullanıcısının fikri', more: 'Devamını göster',
      empty: 'Şu an açık istek yok. İlki seninki olabilir.',
      down: 'İstekler şu anda yüklenemiyor.', retry: 'Tekrar dene',
      sent: 'Teşekkürler.', sentNote: 'İsteğin onaylandıktan sonra burada görünecek. Eklenince de jeneriğe girecek.', another: 'Bir istek daha gönder',
      sending: 'Gönderiliyor…', send: 'Gönder', light: 'Açık görünüme geç', dark: 'Koyu görünüme geç',
      errors: {
        title_required: 'Önce ne istediğini yaz.', email_invalid: 'E-posta adresini kontrol et ya da boş bırak.',
        too_many: 'Şu an yeni istek alamıyoruz. Yarın tekrar dene.', other: 'İsteğin gönderilemedi. Tekrar dene.',
      },
    },
  }[lang];
  const NEWS = lang === 'tr' ? '../../whats-new/tr/' : '../whats-new/';
  const $ = id => document.getElementById(id);

  // ---- Small helpers
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined) node.setAttribute(k, v);
    }
    node.append(...children.filter(Boolean));
    return node;
  };
  const svg = (tag, props, ...children) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
    node.append(...children);
    return node;
  };
  const LINE = { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const icon = (d, width = 2.4) => svg('svg', { viewBox: '0 0 24 24', ...LINE, 'stroke-width': width, 'aria-hidden': 'true' }, svg('path', { d }));
  const call = async (path = '', options) => {
    const res = await fetch(API + path, options && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error('request failed'), { code: body.error });
    return body;
  };

  // ---- Votes: a random id in this browser, and what it voted for
  const memory = {};
  const read = key => { try { return localStorage.getItem(key); } catch { return memory[key] ?? null; } };
  const write = (key, value) => { memory[key] = value; try { localStorage.setItem(key, value); } catch {} };
  const voter = () => {
    let id = read('lumen-voter');
    if (!id) write('lumen-voter', id = crypto.randomUUID());
    return id;
  };
  let mine = new Set();
  try { mine = new Set(JSON.parse(read('lumen-votes') || '[]')); } catch {}

  // onChange lets the poster follow the count.
  const wantButton = (item, title, onChange) => {
    const count = el('span', { class: 'n' }), word = el('span');
    const button = el('button', { class: 'want', type: 'button' }, icon('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4', 2.2), word, count);
    const show = () => {
      const on = mine.has(item.id);
      word.textContent = on ? T.wanted : T.want;
      count.textContent = item.votes || '';
      button.setAttribute('aria-pressed', on);
      button.setAttribute('aria-label', `${on ? T.wanted : T.want}: ${title}${item.votes ? `, ${item.votes}` : ''}`);
      onChange();
    };
    button.addEventListener('click', async () => {
      if (button.dataset.busy) return;
      button.dataset.busy = '1';
      const on = !mine.has(item.id), before = item.votes;
      const set = value => { value ? mine.add(item.id) : mine.delete(item.id); write('lumen-votes', JSON.stringify([...mine])); };
      set(on); item.votes = Math.max(0, before + (on ? 1 : -1)); show();
      try { item.votes = (await call('/vote', { id: item.id, voter: voter(), on })).votes; }
      catch { set(!on); item.votes = before; }
      delete button.dataset.busy;
      show();
    });
    show();
    return button;
  };

  // ---- Pictures: the words of a request pick its symbol, its id the color and the side the light comes from
  const SHAPE = {
    bulb: 'M9.2 18h5.6M10.2 21h3.6M12 3a6.3 6.3 0 0 0-3.9 11.2c.8.7 1.1 1.2 1.1 1.8h5.6c0-.6.3-1.1 1.1-1.8A6.3 6.3 0 0 0 12 3z',
    mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
    find: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21',
    people: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20a6.5 6.5 0 0 1 13 0M16 5.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
    person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 21a7.5 7.5 0 0 1 15 0',
    again: 'M4 11a7 7 0 0 1 12-4l3 3M19 4v6h-6M20 13a7 7 0 0 1-12 4l-3-3M5 20v-6h6',
    balloon: 'M12 1.5a5.6 5.6 0 0 0-5.6 6c0 3.7 2.9 6.8 5.6 6.8s5.6-3.1 5.6-6.8a5.6 5.6 0 0 0-5.6-6zM12 14.3l-1.6 2.2h3.2zM12 16.5c0 2.2-2 2.2-2 5',
    tv: 'M4.5 5h15A1.5 1.5 0 0 1 21 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5zM9 21h6',
    cloud: 'M7 19a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 11a4 4 0 0 1-.5 8z',
    down: 'M12 3v11M7.5 9.5 12 14l4.5-4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
    grid: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
    bell: 'M12 3.5a5.5 5.5 0 0 0-5.5 5.5c0 5-2 6.5-2 8h15c0-1.5-2-3-2-8A5.5 5.5 0 0 0 12 3.5zM10 20.5a2.2 2.2 0 0 0 4 0',
    calendar: 'M5.5 5.5h13a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19V7a1.5 1.5 0 0 1 1.5-1.5zM4 10.5h16M8 3v4M16 3v4',
    star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z',
    heart: 'M12 20.5S3.5 15.6 3.5 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.4c0 6.2-8.5 11.1-8.5 11.1z',
    play: 'M7.5 4.5 19 12 7.5 19.5z',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.6 2.5 3.8 5.6 3.8 9S14.6 18.5 12 21c-2.6-2.5-3.8-5.6-3.8-9S9.4 5.5 12 3z',
    watch: 'M8.5 6.5h7A2.5 2.5 0 0 1 18 9v6a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 15V9a2.5 2.5 0 0 1 2.5-2.5zM9 6.5 9.7 3h4.6l.7 3.5M9 17.5l.7 3.5h4.6l.7-3.5M12 10v2.5l1.5 1',
    chart: 'M4 20.5h16M6.5 17v-5M12 17V5M17.5 17V9',
    drop: 'M12 3.5s-6 6.2-6 10.5a6 6 0 0 0 12 0c0-4.3-6-10.5-6-10.5zM9 14.5a3 3 0 0 0 2.5 2.7',
    lock: 'M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5zM8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2',
    ticket: 'M3.5 7h17v3.2a1.9 1.9 0 0 0 0 3.6V17h-17v-3.2a1.9 1.9 0 0 0 0-3.6zM14.5 7.5v1.5M14.5 11.2v1.6M14.5 15v1.5',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    book: 'M12 6.5C10 5 7 4.5 3.5 4.5v14C7 18.5 10 19 12 20.5c2-1.5 5-2 8.5-2v-14C17 4.5 14 5 12 6.5zM12 6.5v14',
    pencil: 'M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5',
    share: 'M12 15V3.5M8 7l4-4 4 4M7 11H5v9.5h14V11h-2',
    cup: 'M8 4h8v6a4 4 0 0 1-8 0zM8 5.5H4.5c0 3 1.2 5 3.7 5.3M16 5.5h3.5c0 3-1.2 5-3.7 5.3M12 14v4M8.5 20.5h7M10 18h4v2.5',
    phone: 'M8.5 2.5h7A2 2 0 0 1 17.5 4.5v15a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM10.5 5h3',
    bolt: 'M13 2.5 5 13.5h6l-1 8 8-11h-6z',
    image: 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5zM4 17l5-5 4 4 2.5-2.5 4.5 4M15.5 8a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z',
    film: 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5zM8 4.5v15M16 4.5v15M3.5 9.5H8M3.5 14.5H8M16 9.5h4.5M16 14.5h4.5M8 12h8',
  };
  // The first match wins, so the more telling words come first. Text is compared without accents.
  const WORDS = [
    ['balloon', /\b(cocuk|kids?\b|child|aile|family)/], ['grid', /widget|bilesen/], ['mic', /\b(siri|sesli|voice|shortcut|kestirme|kisayol)/],
    ['watch', /apple watch|watchos|akilli saat/], ['down', /ice aktar|disa aktar|aktarma|\b(import|export|trakt|letterboxd|anilist|simkl|tv time)/],
    ['tv', /apple tv|televizyon|tvos|\btv\b/], ['cloud', /icloud|senkron|esitle|\bsync|yedek|backup/], ['people', /arkadas|friend|\bortak|sosyal|social|topluluk|communit/],
    ['again', /yeniden izle|tekrar izle|rewatch/], ['person', /profil|\bhesa[bp]|account|oyuncu|yonetmen|\b(actor|cast|director)/],
    ['bell', /bildirim|hatirlat|notif|remind|\balert/], ['calendar', /takvim|calendar|schedule|yayin tarih|release date/], ['chart', /istatistik|\bstat|grafik|chart|wrapped/],
    ['star', /\b(puan|yildiz|rating|rate\b|stars?\b)/], ['heart', /favori|begen|\blike/], ['globe', /\bdil(i|ler|in|de)?\b|languag|ceviri|cevir|translat|altyazi|subtitle|turkce/],
    ['cup', /oscar|\bodul|award/], ['ticket', /sinema|cinema|theat(er|re)|bilet|ticket/], ['play', /fragman|trailer|video|oynat|\bplay(er|back|ing)?\b/],
    ['drop', /\btema|\brenk|theme|colou?r|karanlik|koyu|dark mode|gorunum|appearance|\bikon|\bicon/], ['lock', /gizli|sifre|kilit|\block|passcode|face id|privacy/],
    ['image', /\bafis|poster|kapak|fotograf|\bimage|artwork|\bcover|gorsel/], ['book', /kitap|\bbook|manga/], ['pencil', /\bnot(u|lar|e|es)?\b|yorum|gunlu|journal|diary|review/],
    ['share', /paylas|\bshar(e|ing)/], ['find', /spotlight|\bara(ma)?\b|\baramada|search|\bfilt/], ['list', /liste|(\b|play|watch)list|koleksiyon|collection|sirala|\bsort/],
    ['bolt', /\bhiz|performans|speed|fast(er)?\b|\bpil\b|batarya|battery/], ['phone', /iphone|ipad|\bduo\b|\bfold|android/], ['film', /film|movie|\bdizi|\bshows?\b|series|bolum|episode|anime/],
  ];
  const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const symbolOf = (...texts) => {
    for (const text of texts.filter(Boolean).map(plain)) for (const [name, words] of WORDS) if (words.test(text)) return name;
    return 'bulb';
  };
  const look = item => {
    const n = [...item.id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
    return { symbol: symbolOf([item.title_en, item.title_tr].filter(Boolean).join(' / '), item.body_en, item.body_tr), gel: n % 5, from: 30 + (n >>> 4) % 141 };
  };
  const scene = ({ symbol, from }) => {
    const cone = (r, opacity) => svg('path', { d: `M${from}-14 ${100 - r} 162h${2 * r}z`, opacity });
    const pool = (rx, ry, opacity) => svg('ellipse', { cx: 100, cy: 162, rx, ry, opacity });
    return svg('svg', { class: 'scene', viewBox: '0 0 200 186', 'aria-hidden': 'true' },
      svg('g', { class: 'beam' }, cone(74, .15), cone(50, .2), cone(28, .24), pool(74, 13, .35), pool(46, 8, .7)),
      svg('path', { d: SHAPE[symbol], ...LINE, 'stroke-width': 1.6, transform: 'translate(66 92) scale(2.85)' }));
  };

  // ---- Lists
  const pick = (item, field) => item[`${field}_${lang}`] ? [item[`${field}_${lang}`], null] : [item[`${field}_${other}`], other];
  const poster = item => {
    const [title, titleLang] = pick(item, 'title');
    const [body, bodyLang] = pick(item, 'body');
    const art = look(item);
    const by = item.name ? T.by(item.name) : item.from_owner ? null : T.byUser;
    const box = el('div', { class: `poster gel-${art.gel}` }, scene(art),
      item.status !== 'open' && el('span', { class: item.status === 'in_progress' ? 'chip on' : 'chip', text: T[item.status] }),
      el('div', { class: 'words' }, el('h3', { class: title.length > 38 ? 'long' : null, text: title, lang: titleLang }), by && el('p', { text: by })));
    lit.push({ box, item });
    return el('article', { class: 'film' }, box, body && el('p', { class: 'body', text: body, lang: bodyLang }), wantButton(item, title, () => relight()));
  };
  // What is being made is fully lit, what is planned nearly so. The rest shine by their votes, compared with the most wanted one.
  let lit = [];
  const relight = () => {
    const top = Math.max(4, ...lit.map(({ item }) => item.votes));
    lit.forEach(({ box, item }) => box.style.setProperty('--light', ({ in_progress: 1, planned: .75 })[item.status] ?? (.34 + .66 * item.votes / top).toFixed(2)));
  };
  const group = (id, title, note, items) => el('section', { class: 'group', id },
    el('h2', { class: 'display' }, document.createTextNode(title), el('span', { text: items.length })), el('p', { text: note }), el('div', { class: 'posters' }, ...items.map(poster)));

  // ---- The credits: what was added and who asked for it, ending with a line for the visitor
  const credits = (() => {
    const root = $('added'), box = $('roll'), beam = $('beam'), prop = $('prop'), hold = $('hold');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const NEXT = { symbol: 'bulb', gel: 0 };
    let rows = [], lists = [], span = 0, y = 0, target = null, mode = 'none', stopped = false, over = false, typing = false, seen = true;
    let current = -1, symbol = '', frame = 0, last = 0, timer = 0;

    const light = (art, row) => {
      root.className = root.className.replace(/gel-\d/, `gel-${art.gel}`);
      if (symbol !== art.symbol) { symbol = art.symbol; prop.replaceChildren(icon(SHAPE[symbol], 1.6)); }
      rows.forEach(r => r.node.classList.toggle('lit', r.index === row));
    };
    const activate = index => { if (index !== current) { current = index; light(rows.find(r => r.index === index).art, index); } };
    const count = () => rows.length / lists.length;

    const line = (index, art, what, whatLang, who) => {
      const node = el('li', { class: who ? 'credit' : 'credit solo' }, el('span', { text: what, lang: whatLang }), who && el('b', { text: who }));
      rows.push({ node, index, art, what: node.firstChild, who: node.lastChild });
      return node;
    };
    const build = items => {
      let index = 0, build = null;
      const list = el('ul', { class: 'credits' });
      for (const item of items) {
        const n = Number(item.shipped_build), [title, titleLang] = pick(item, 'title');
        if (n !== build) list.append(el('li', { class: 'build' }, el('a', { href: `${NEWS}#build-${n}`, text: T.build(n) })));
        build = n;
        list.append(line(index++, look(item), title, titleLang, item.name));
      }
      list.append(el('li', { class: 'build' }, el('span', { class: 'coming', text: T.next })), line(index, NEXT, T.yourIdea, null, T.yourName));
      list.lastChild.classList.add('mine');
      return list;
    };

    const place = () => { lists.forEach(l => { l.style.transform = `translateY(${-y}px)`; }); };
    // The row under the light is the first one below the top edge.
    const spot = at => { const r = rows.find(r => r.top + r.tall > at + 34) || rows[rows.length - 1]; activate(r.index); };
    const tick = t => {
      const dt = Math.min(.05, (t - last) / 1000); last = t; frame = 0;
      if (mode !== 'roll' || !seen) return;
      if (target !== null) y += (target - y) * Math.min(1, dt * 5);
      else if (!stopped && !over) y += 24 * dt;
      if (y >= span) { y -= span; if (target !== null) target -= span; }
      place();
      if (!typing) spot(y);
      run();
    };
    const run = () => { if (!frame && mode === 'roll' && seen) frame = requestAnimationFrame(tick); };
    const step = () => {
      clearInterval(timer);
      if (mode === 'step' && !still.matches && count() > 1) timer = setInterval(() => { if (!stopped && !over && !typing && seen) activate((current + 1) % count()); }, 3600);
    };
    const button = () => {
      hold.hidden = !(mode === 'roll' || (mode === 'step' && !still.matches && count() > 1));
      hold.setAttribute('aria-label', stopped ? T.play : T.pause);
      hold.replaceChildren(icon(stopped ? 'M8 5l11 7-11 7z' : 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', 0));
    };
    const topOf = li => li.offsetTop + li.parentNode.offsetTop; // the lists are positioned, so this holds while they move
    const measure = () => rows.forEach(r => { r.top = topOf(r.node); r.tall = r.node.offsetHeight; });
    let shown = [];
    const draw = items => {
      shown = items; rows = []; current = -1; target = null; y = 0;
      box.className = 'roll'; box.removeAttribute('tabindex'); box.scrollTop = 0;
      lists = [build(items)];
      root.classList.toggle('sparse', !items.length);
      box.replaceChildren(...lists);
      const tall = lists[0].offsetHeight;
      if (tall <= box.clientHeight) { mode = 'step'; box.classList.add('short'); }
      else if (still.matches) { mode = 'free'; box.classList.add('free'); box.tabIndex = 0; }
      else {
        mode = 'roll';
        const copy = build(items); // the same names again below, so the roll never ends
        copy.setAttribute('aria-hidden', 'true'); copy.inert = true;
        lists.push(copy); box.append(copy); span = copy.offsetTop;
      }
      measure(); write(); step(); button(); run();
      if (!typing) activate(0);
    };
    // What the visitor types shows on the last line, under its own symbol.
    let idea = '', who = '';
    const write = () => {
      const typed = idea.trim() || who.trim();
      rows.filter(r => r.art === NEXT).forEach(r => { r.what.textContent = idea.trim() || T.yourIdea; r.who.textContent = who.trim() || T.yourName; });
      if (rows.length) measure();
      typing = Boolean(typed);
      if (!typing) { target = null; current = -1; if (rows.length) mode === 'roll' ? spot(y) : activate(0); run(); return; }
      current = count() - 1;
      light({ symbol: symbolOf(idea), gel: NEXT.gel }, current);
      const row = rows.find(r => r.index === current && r.top - 44 >= y) || rows[current];
      if (mode === 'roll') { target = row.top - 44; run(); }
      if (mode === 'free') box.scrollTop = row.top - 44;
    };

    hold.addEventListener('click', () => { stopped = !stopped; button(); });
    box.addEventListener('pointerenter', e => { over = e.pointerType === 'mouse'; });
    box.addEventListener('pointerleave', () => { over = false; });
    box.addEventListener('focusin', e => {
      over = true;
      if (mode !== 'roll') return;
      box.scrollTop = 0;
      target = Math.max(0, topOf(e.target.closest('li')) - 60); run();
    });
    box.addEventListener('focusout', () => { over = false; if (!typing) target = null; });
    box.addEventListener('scroll', () => { if (mode === 'free' && !typing) spot(box.scrollTop); else if (mode === 'roll') box.scrollTop = 0; });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = performance.now(); run(); }).observe(root);
    let width = box.clientWidth;
    new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; draw(shown); } }).observe(box);
    still.addEventListener('change', () => draw(shown));
    return { draw, type: (a, b) => { idea = a; who = b; write(); }, dim: on => root.classList.toggle('dim', on) };
  })();

  const lists = $('lists');
  const show = items => {
    const newest = (a, b) => b.created_at.localeCompare(a.created_at);
    const wanted = (a, b) => b.votes - a.votes || newest(a, b);
    const is = (...s) => items.filter(i => s.includes(i.status));
    const todo = [...is('in_progress').sort(wanted), ...is('planned').sort(wanted)];
    const open = is('open').sort(wanted);
    // The credits grow when they fill up. Whoever is already past them stays where they are.
    const top = () => $('send').getBoundingClientRect().top, before = top();
    credits.draw(is('shipped').sort((a, b) => b.shipped_build - a.shipped_build || wanted(a, b)));
    if (scrollY > 200) scrollBy({ top: top() - before, behavior: 'instant' });
    lit = [];
    lists.replaceChildren(
      ...(todo.length ? [group('todo', T.todo, T.todoNote, todo)] : []),
      open.length ? group('requests', T.open, T.openNote, open)
        : el('section', { class: 'group', id: 'requests' }, el('h2', { class: 'display', text: T.open }), el('div', { class: 'quiet' }, el('p', { text: T.empty }))));
    relight();
    lists.querySelectorAll('.body').forEach(p => {
      if (p.scrollHeight <= p.clientHeight + 2) return;
      const more = el('button', { class: 'more', type: 'button', text: T.more, onclick: () => { p.classList.add('all'); more.remove(); } });
      p.after(more);
    });
    // The lists arrive after the page, so a link to one of them is followed now.
    const goal = location.hash && location.hash !== '#send' && document.getElementById(location.hash.slice(1));
    if (goal) goal.scrollIntoView();
  };
  const load = async () => {
    credits.dim(true);
    lists.replaceChildren(el('div', { class: 'group' }, el('div', { class: 'posters' }, ...[1, 2, 3, 4, 5].map(() => el('div', { class: 'wait' })))));
    try { show((await call()).items); }
    catch {
      lists.replaceChildren(el('div', { class: 'group' }, el('div', { class: 'quiet' }, el('p', { text: T.down }), el('p', {}, el('button', { class: 'ghost', type: 'button', text: T.retry, onclick: load })))));
    }
    credits.dim(false);
  };

  // ---- Form
  const form = $('form'), problem = $('problem');
  const submit = form.querySelector('[type=submit]');
  const first = () => form.elements.title.focus({ preventScroll: true });
  const jump = () => {
    const beside = innerWidth >= 1180; // the form stands beside the headline, so the page stays at its top
    if (beside) scrollTo({ top: 0, behavior: 'instant' });
    $('send').scrollIntoView({ block: beside ? 'nearest' : 'start', behavior: 'instant' });
    first();
  };
  // "Send a request" on the other pages. The browser takes the focus away when it follows the link, so this waits for it.
  if (location.hash === '#send') document.readyState === 'complete' ? jump() : addEventListener('load', () => setTimeout(jump));
  document.querySelector('.jump').addEventListener('click', e => { e.preventDefault(); $('send').scrollIntoView(); first(); });
  const fail = code => {
    problem.textContent = T.errors[code] || T.errors.other;
    const field = { title_required: 'title', email_invalid: 'email' }[code];
    if (field) { form.elements[field].setAttribute('aria-invalid', 'true'); form.elements[field].focus(); }
  };
  form.addEventListener('input', e => {
    e.target.removeAttribute('aria-invalid'); problem.textContent = '';
    credits.type(form.elements.title.value, form.elements.name.value);
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!data.title.trim()) return fail('title_required');
    if (data.email && !form.elements.email.checkValidity()) return fail('email_invalid');
    problem.textContent = ''; submit.disabled = true; submit.textContent = T.sending;
    try {
      await call('', { lang, ...data });
      form.reset();
      const again = el('button', { class: 'ghost', type: 'button', text: T.another, onclick: () => { done.replaceWith(form); clearTimeout(resume); credits.type('', ''); first(); } });
      const resume = setTimeout(() => credits.type('', ''), 8000); // the credits roll on after a while
      const name = data.name.trim();
      const done = el('div', { class: 'slip', role: 'status' }, el('h2', { class: 'display', text: T.sent }),
        el('div', { class: name ? 'credit' : 'credit solo' }, el('span', { text: data.title.trim() }), name && el('b', { text: name })), el('p', { text: T.sentNote }), again);
      form.replaceWith(done);
      again.focus({ preventScroll: true });
    } catch (error) { fail(error.code); }
    submit.disabled = false; submit.textContent = T.send;
  });

  // ---- Appearance button, as on the other pages
  const theme = $('themebtn');
  const label = () => theme.setAttribute('aria-label', document.documentElement.dataset.theme === 'light' ? T.dark : T.light);
  label();
  theme.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    window.lumenThemeStore.set(next); window.lumenTheme(next); label();
  });
  credits.draw([]);
  load();
})();
