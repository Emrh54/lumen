// Requests page: shows the approved items, takes new ones and votes.
// Everything visitors wrote goes in through textContent, never as HTML.
(() => {
  'use strict';
  const API = 'https://ybyslehjzkkfeglzjodb.supabase.co/functions/v1/requests';
  const lang = document.documentElement.lang === 'tr' ? 'tr' : 'en';
  const other = lang === 'tr' ? 'en' : 'tr';
  const T = {
    en: {
      todo: 'Coming up', todoNote: "What we're working on, and what's next.",
      open: 'Requests', openNote: 'Want one of these too? Add your vote.',
      done: 'Added', doneNote: 'Requests that made it into Lumen.',
      planned: 'Planned', in_progress: 'In progress', build: n => `Build ${n}`,
      want: 'I want this too', wantLabel: t => `I want this too: ${t}`, by: 'Requested by', more: 'Show more',
      empty: 'No open requests right now. Yours can be the first.',
      down: "Requests can't be loaded right now.", retry: 'Try again',
      sent: 'Thank you.', sentNote: "Your request will appear here once it's approved.", another: 'Send another',
      sending: 'Sending…', send: 'Send', light: 'Switch to light appearance', dark: 'Switch to dark appearance',
      errors: {
        title_required: "Write what you'd like first.", email_invalid: 'Check the email address, or leave it empty.',
        too_many: "New requests can't be taken right now. Please try again tomorrow.", other: "Your request couldn't be sent. Please try again.",
      },
    },
    tr: {
      todo: 'Yapılacaklar', todoNote: 'Üzerinde çalıştıklarımız ve sıradakiler.',
      open: 'İstekler', openNote: 'Bunlardan birini sen de istiyorsan oy ver.',
      done: 'Eklendi', doneNote: "Lumen'e giren istekler.",
      planned: 'Planlandı', in_progress: 'Yapılıyor', build: n => `Build ${n}`,
      want: 'Ben de istiyorum', wantLabel: t => `Ben de istiyorum: ${t}`, by: 'İsteyen:', more: 'Devamını göster',
      empty: 'Şu an açık istek yok. İlki seninki olabilir.',
      down: 'İstekler şu anda yüklenemiyor.', retry: 'Tekrar dene',
      sent: 'Teşekkürler.', sentNote: 'İsteğin onaylandıktan sonra burada görünecek.', another: 'Bir istek daha gönder',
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
  const icon = (d, width = 2.4) => {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  };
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

  const wantButton = (item, title) => {
    const count = el('span', { class: 'n' });
    const button = el('button', { class: 'want', type: 'button', 'aria-label': T.wantLabel(title) }, icon('M12 19V6M6 11.5L12 5.5l6 6'), el('span', { text: T.want }), count);
    const show = () => { button.setAttribute('aria-pressed', mine.has(item.id)); count.textContent = item.votes || ''; };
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

  // ---- Lists
  const pick = (item, field) => item[`${field}_${lang}`] ? [item[`${field}_${lang}`], null] : [item[`${field}_${other}`], other];
  const card = item => {
    const [title, titleLang] = pick(item, 'title');
    const [body, bodyLang] = pick(item, 'body');
    const chip = item.status === 'shipped'
      ? el('a', { class: 'chip', href: `${NEWS}#build-${Number(item.shipped_build)}` }, document.createTextNode(T.build(Number(item.shipped_build))), icon('M9 6l6 6-6 6', 2.8))
      : item.status === 'open' ? null : el('span', { class: item.status === 'in_progress' ? 'chip on' : 'chip', text: T[item.status] });
    const by = item.name && el('span', { class: 'by' }, el('i', { 'aria-hidden': 'true', text: [...item.name][0].toLocaleUpperCase(lang) }),
      el('span', {}, document.createTextNode(`${T.by} `), el('b', { text: item.name })));
    const want = item.status === 'shipped' ? null : wantButton(item, title);
    return el('article', { class: 'idea' }, chip, el('h3', { text: title, lang: titleLang }),
      body && el('p', { class: 'body', text: body, lang: bodyLang }), (by || want) && el('div', { class: 'end' }, by, want));
  };
  const group = (id, title, note, items) => el('section', { class: 'group', id },
    el('h2', { class: 'display' }, document.createTextNode(title), el('span', { text: items.length })), el('p', { text: note }), el('div', { class: 'cards' }, ...items.map(card)));

  const lists = $('lists');
  const show = items => {
    const newest = (a, b) => b.created_at.localeCompare(a.created_at);
    const wanted = (a, b) => b.votes - a.votes || newest(a, b);
    const is = (...s) => items.filter(i => s.includes(i.status));
    const todo = [...is('in_progress').sort(wanted), ...is('planned').sort(wanted)];
    const open = is('open').sort(wanted);
    const done = is('shipped').sort((a, b) => b.shipped_build - a.shipped_build || wanted(a, b));
    lists.replaceChildren(
      ...(todo.length ? [group('todo', T.todo, T.todoNote, todo)] : []),
      open.length ? group('requests', T.open, T.openNote, open)
        : el('section', { class: 'group', id: 'requests' }, el('h2', { class: 'display', text: T.open }), el('div', { class: 'quiet' }, el('p', { text: T.empty }))),
      ...(done.length ? [group('added', T.done, T.doneNote, done)] : []));
    lists.querySelectorAll('.body').forEach(p => {
      if (p.scrollHeight <= p.clientHeight + 2) return;
      const more = el('button', { class: 'more', type: 'button', text: T.more, onclick: () => { p.classList.add('all'); more.remove(); } });
      p.after(more);
    });
    // The lists arrive after the page, so a link to one of them is followed now.
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  };
  const load = async () => {
    lists.replaceChildren(el('div', { class: 'group' }, el('div', { class: 'cards' }, ...[1, 2, 3, 4].map(() => el('div', { class: 'wait' })))));
    try { show((await call()).items); }
    catch {
      lists.replaceChildren(el('div', { class: 'group' }, el('div', { class: 'quiet' }, el('p', { text: T.down }), el('p', {}, el('button', { class: 'ghost', type: 'button', text: T.retry, onclick: load })))));
    }
  };

  // ---- Form
  const form = $('form'), ask = $('ask'), opener = $('open'), problem = $('problem');
  const submit = form.querySelector('[type=submit]');
  const toggle = open => {
    ask.classList.toggle('open', open);
    ask.inert = !open;
    opener.setAttribute('aria-expanded', open);
    if (open) form.elements.title.focus({ preventScroll: true });
  };
  opener.addEventListener('click', () => toggle(!ask.classList.contains('open')));
  if (location.hash === '#send') toggle(true); // "Send a request" on the other pages
  const fail = code => {
    problem.textContent = T.errors[code] || T.errors.other;
    const field = { title_required: 'title', email_invalid: 'email' }[code];
    if (field) { form.elements[field].setAttribute('aria-invalid', 'true'); form.elements[field].focus(); }
  };
  form.addEventListener('input', e => { e.target.removeAttribute('aria-invalid'); problem.textContent = ''; });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!data.title.trim()) return fail('title_required');
    if (data.email && !form.elements.email.checkValidity()) return fail('email_invalid');
    problem.textContent = ''; submit.disabled = true; submit.textContent = T.sending;
    try {
      await call('', { lang, ...data });
      form.reset();
      const again = el('button', { class: 'ghost', type: 'button', text: T.another, onclick: () => { done.replaceWith(form); form.elements.title.focus(); } });
      const done = el('div', { class: 'panel' }, el('div', { class: 'sent', role: 'status' }, icon('M4.5 12.5l5 5 10-11', 2), el('h2', { class: 'display', text: T.sent }), el('p', { text: T.sentNote }), again));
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
  load();
})();
