// The owner's page: approves, edits, ships and deletes requests, adds to the to-do list, and looks at
// what people report in Spaces.
// The key is asked for here, kept for this tab only, and sent only to our server.
// Everything visitors wrote goes in through textContent or a field's value, never as HTML.
(() => {
  'use strict';
  const SERVER = 'https://ybyslehjzkkfeglzjodb.supabase.co/functions/v1';
  const API = `${SERVER}/requests/admin`, REPORTS = `${SERVER}/reports/admin`;
  const stored = (area, key) => { try { return area().getItem(key); } catch { return null; } };
  const theme = stored(() => localStorage, 'lumen-theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = theme;

  const STATUS = { pending: 'Onay bekliyor', open: 'Yayında', planned: 'Planlandı', in_progress: 'Yapılıyor', shipped: 'Eklendi', rejected: 'Reddedildi' };
  const TABS = [
    ['Onay bekleyen', ['pending'], 'Onay bekleyen istek yok.'],
    ['İstekler', ['open'], 'Yayında açık istek yok.'],
    ['Yapılacaklar', ['in_progress', 'planned'], 'Yapılacak yok. "Yeni ekle" ile ekleyebilirsin.'],
    ['Eklenenler', ['shipped'], 'Henüz eklenen yok.'],
    ['Reddedilenler', ['rejected'], 'Reddedilen yok. Reddedilenler 30 gün sonra silinir.'],
  ];
  const KIND = { space: 'Space', member: 'Kişi', review: 'Yorum', reply: 'Yanıt', collection: 'Koleksiyon', poll: 'Oylama', night: 'İzleme gecesi', challenge: 'Meydan okuma' };
  const REASON = { harassment: 'Taciz veya zorbalık', hate: 'Nefret veya tehdit', sexual: 'Çıplaklık veya cinsel içerik', spam: 'Spam veya dolandırıcılık', other: 'Başka bir şey' };
  const ERRORS = {
    title_required: 'En az bir dilde başlık yaz.', title_too_long: 'Başlık en fazla 120 karakter olabilir.', body_too_long: 'Ayrıntı en fazla 1500 karakter olabilir.', note_too_long: 'Not en fazla 300 karakter olabilir.',
    build_required: '"Eklendi" için build numarasını yaz.', build_invalid: 'Build numarası tam sayı olmalı.', email_invalid: 'E-posta adresi geçerli değil.',
    not_found: 'Bu kayıt artık yok.', unauthorized: 'Anahtar yanlış.', admin_not_set_up: 'Anahtar sunucuda henüz tanımlı değil.', other: 'Sunucuya ulaşılamadı. Tekrar dene.',
  };
  let key = stored(() => sessionStorage, 'lumen-requests-key') || '';
  // The notice on the owner's phone opens the page at the reports.
  const atReports = () => location.hash === '#bildirimler';
  let items = [], tab = atReports() ? TABS.length : 0, editing = null;
  // Null while the server can't be asked about them: the tab isn't there then.
  let reports = null;
  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'text') node.textContent = v;
      else if (k === 'value') node.value = v ?? '';
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v);
    }
    node.append(...children.filter(Boolean));
    return node;
  };
  const call = async (method, path = '', body, api = API) => {
    const res = await fetch(api + path, { method, headers: { 'x-admin-key': key, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error('request failed'), { code: data.error });
    return data;
  };
  const message = error => ERRORS[error.code] || ERRORS.other;

  // ---- Signing in
  const leave = text => {
    key = ''; items = []; reports = null; editing = null;
    try { sessionStorage.removeItem('lumen-requests-key'); } catch {}
    $('list').replaceChildren(); $('new').replaceChildren();
    $('desk').hidden = $('leave').hidden = true;
    $('door').hidden = false; $('key').value = ''; $('doorproblem').textContent = text || '';
    $('key').focus();
  };
  const refresh = async () => {
    const [requests, reported] = await Promise.all([call('GET'), call('GET', '', undefined, REPORTS).catch(() => null)]);
    items = requests.items; reports = reported;
    draw();
  };
  const enter = async () => {
    try {
      await refresh();
      try { sessionStorage.setItem('lumen-requests-key', key); } catch {}
      $('door').hidden = true; $('desk').hidden = $('leave').hidden = false;
    } catch (error) { leave(message(error)); }
  };

  // ---- Actions
  const run = async work => {
    $('problem').textContent = '';
    try { await work(); editing = null; await refresh(); return true; }
    catch (error) {
      if (error.code === 'unauthorized') leave(message(error));
      else $('problem').textContent = message(error);
      return false;
    }
  };
  const set = (item, status) => run(() => call('PATCH', `/${item.id}`, { status }));
  const button = (text, onclick, kind = 'ghost') => el('button', { class: kind, type: 'button', text, onclick });
  // Asks once more in the button itself.
  const twice = (text, sure, work) => {
    const b = button(text, () => {
      if (b.dataset.sure) return run(work);
      b.dataset.sure = '1'; b.textContent = sure;
    }, 'ghost bad');
    b.addEventListener('blur', () => { delete b.dataset.sure; b.textContent = text; });
    return b;
  };
  const removal = item => twice('Sil', 'Evet, kalıcı olarak sil', () => call('DELETE', `/${item.id}`));

  // ---- Editor, opened in place
  let fieldId = 0;
  const field = (label, name, value, { tag = 'input', note, ...props } = {}, ...children) => {
    const id = `e${++fieldId}`;
    const input = el(tag, { id, name, ...props }, ...children);
    input.value = value ?? '';
    return el('div', { class: 'field' }, el('label', { for: id }, document.createTextNode(label + ' '), note && el('span', { text: note })), input);
  };
  // The server sends the note's fields once it can keep them. Until then nothing typed here may get lost.
  const takesNotes = () => !items.some(i => !('note_tr' in i));
  const editor = (item, status, done) => {
    const problem = el('p', { class: 'problem', role: 'alert' });
    const form = el('form', { class: item.id ? 'panel edit' : 'panel', novalidate: '' },
      el('div', { class: 'pair' }, field('Başlık', 'title_tr', item.title_tr, { note: 'Türkçe', maxlength: 120 }), field('Başlık', 'title_en', item.title_en, { note: 'İngilizce', maxlength: 120, lang: 'en' })),
      el('div', { class: 'pair' }, field('Ayrıntı', 'body_tr', item.body_tr, { tag: 'textarea', note: 'Türkçe', maxlength: 1500 }), field('Ayrıntı', 'body_en', item.body_en, { tag: 'textarea', note: 'İngilizce', maxlength: 1500, lang: 'en' })),
      takesNotes() && el('div', { class: 'pair' }, field('Notun', 'note_tr', item.note_tr, { tag: 'textarea', class: 'short', note: 'Türkçe, herkes görür', maxlength: 300 }), field('Notun', 'note_en', item.note_en, { tag: 'textarea', class: 'short', note: 'İngilizce, herkes görür', maxlength: 300, lang: 'en' })),
      el('div', { class: 'pair' },
        field('Durum', 'status', status, { tag: 'select' }, ...Object.entries(STATUS).map(([value, text]) => el('option', { value, text }))),
        field('Build numarası', 'shipped_build', item.shipped_build, { note: 'eklenince', inputmode: 'numeric', autocomplete: 'off' })),
      el('div', { class: 'pair' }, field('İsteyen', 'name', item.name, { note: 'sayfada görünür', maxlength: 60, autocomplete: 'off' }), field('E-posta', 'email', item.email, { note: 'yalnızca sen görürsün', maxlength: 254, autocomplete: 'off', autocapitalize: 'off' })),
      problem,
      el('div', { class: 'acts' }, el('button', { class: 'pill', type: 'submit', text: 'Kaydet' }), button('Vazgeç', done), item.id && removal(item)));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const build = data.shipped_build.trim();
      data.shipped_build = build === '' ? null : /^\d+$/.test(build) ? Number(build) : build;
      if (await run(() => item.id ? call('PATCH', `/${item.id}`, data) : call('POST', '', data))) done();
      else { problem.textContent = $('problem').textContent; $('problem').textContent = ''; }
    });
    return form;
  };
  const edit = (item, status = item.status, start = status === 'shipped' && !item.shipped_build ? 'shipped_build' : 'title_tr') => {
    editing = { id: item.id, status }; draw();
    const form = $('list').querySelector('form');
    form?.elements[start].focus();
  };

  // ---- List
  const actions = item => ({
    pending: [button('Onayla', () => set(item, 'open'), 'pill'), button('Yapılacaklara al', () => set(item, 'planned')), button('Reddet', () => set(item, 'rejected'))],
    open: [button('Yapılacaklara al', () => set(item, 'planned'), 'pill'), button('Eklendi', () => edit(item, 'shipped'))],
    planned: [button('Başladım', () => set(item, 'in_progress'), 'pill'), button('Eklendi', () => edit(item, 'shipped'))],
    in_progress: [button('Eklendi', () => edit(item, 'shipped'), 'pill'), button('Planlandı yap', () => set(item, 'planned'))],
    shipped: [], rejected: [button('Onaya geri al', () => set(item, 'pending'))],
  }[item.status]);
  const mail = item => el('a', {
    href: `mailto:${encodeURIComponent(item.email).replace('%40', '@')}?subject=${encodeURIComponent(`Lumen: ${item.title_tr || item.title_en}`)}`, text: item.email,
  });
  const fact = (label, value) => value && el('li', {}, document.createTextNode(`${label} `), typeof value === 'string' ? el('b', { text: value }) : value);
  const row = item => {
    if (editing?.id === item.id) return el('article', { class: 'idea' }, editor(item, editing.status, () => { editing = null; draw(); }));
    const missing = !item.title_en ? 'İngilizce' : !item.title_tr ? 'Türkçe' : null;
    return el('article', { class: 'idea' },
      el('span', { class: item.status === 'in_progress' ? 'chip on' : 'chip', text: item.status === 'shipped' ? `Build ${item.shipped_build}` : STATUS[item.status] }),
      el('h3', { text: item.title_tr || item.title_en }),
      (item.body_tr || item.body_en) && el('p', { class: 'body', text: item.body_tr || item.body_en }),
      (item.note_tr || item.note_en) && el('p', { class: 'mynote' }, el('b', { text: 'Notun: ' }), document.createTextNode(item.note_tr || item.note_en)),
      el('ul', { class: 'facts' }, fact('İsteyen:', item.name || (item.from_owner ? 'Sen' : 'Adını yazmamış')), item.email && fact('E-posta:', mail(item)),
        item.votes > 0 && fact('Oy:', String(item.votes)), fact('Tarih:', new Date(item.created_at).toLocaleDateString('tr', { day: 'numeric', month: 'long' }))),
      missing && !['pending', 'rejected'].includes(item.status) && el('p', { class: 'hint', text: `${missing} başlık yok. O dildeki sayfada diğer dildeki metin görünüyor.` }),
      el('div', { class: 'acts' }, ...actions(item), takesNotes() && !['shipped', 'rejected'].includes(item.status) && button(item.note_tr || item.note_en ? 'Notu değiştir' : 'Not yaz', () => edit(item, item.status, item.note_en && !item.note_tr ? 'note_en' : 'note_tr')), button('Düzenle', () => edit(item)), item.status === 'rejected' && removal(item)));
  };

  // ---- Reports from Spaces
  const day = date => new Date(date).toLocaleDateString('tr', { day: 'numeric', month: 'long' });
  const isOut = member => reports.bans.some(ban => ban.member === member);
  const letIn = member => button('Girişini yeniden aç', () => run(() => call('DELETE', `/bans/${encodeURIComponent(member)}`, undefined, REPORTS)));
  const report = r => {
    const about = reports.items.filter(x => x.author === r.author).length;
    const status = value => run(() => call('PATCH', `/${r.id}`, { status: value }, REPORTS));
    return el('article', { class: 'idea' },
      el('span', { class: r.status === 'open' ? 'chip on' : 'chip', text: REASON[r.reason] }),
      el('h3', { text: KIND[r.kind] }),
      r.photo && el('img', { class: 'reported', src: `data:image/jpeg;base64,${r.photo}`, alt: 'Bildirilen fotoğraf' }),
      r.body && el('p', { class: 'body', text: r.body }),
      el('ul', { class: 'facts' }, fact('Tarih:', day(r.created_at)), fact('Kişi:', r.author.replace(/^_/, '').slice(0, 8)),
        about > 1 && fact('Bu kişi hakkında:', `${about} bildirim`), r.build && fact('Build:', r.build)),
      isOut(r.author) && el('p', { class: 'hint', text: "Bu kişinin Spaces'e girişi kapalı." }),
      el('div', { class: 'acts' },
        r.status === 'open' ? button('Tamamlandı', () => status('closed'), 'pill') : button('Yeniden aç', () => status('open')),
        isOut(r.author) ? letIn(r.author) : twice("Spaces'e girişini kapat", 'Evet, girişini kapat', () =>
          call('POST', '/bans', { member: r.author, name: r.kind === 'member' ? r.body : null }, REPORTS)),
        r.status === 'closed' && twice('Sil', 'Evet, kalıcı olarak sil', () => call('DELETE', `/${r.id}`, undefined, REPORTS))));
  };
  const group = (title, rows) => rows.length ? [el('h2', { class: 'group', text: title }), ...rows] : [];
  const openReports = () => reports.items.filter(r => r.status === 'open');
  const drawReports = () => $('list').replaceChildren(
    el('p', { class: 'hint', text: 'Bildirim, gönderen cihazdan geldiği gibi görünür. Birinin girişini kapatmadan önce o kişi hakkındaki diğer bildirimlere de bak. Tamamlananlar 30 gün sonra silinir.' }),
    ...(openReports().length ? openReports().map(report) : [el('div', { class: 'quiet' }, el('p', { text: 'Bakılacak bildirim yok.' }))]),
    ...group('Tamamlananlar', reports.items.filter(r => r.status === 'closed').map(report)),
    ...group("Spaces'e girişi kapalı olanlar", reports.bans.map(ban => el('article', { class: 'idea' },
      el('h3', { text: ban.name || ban.member.replace(/^_/, '').slice(0, 8) }),
      el('ul', { class: 'facts' }, fact('Tarih:', day(ban.created_at))), el('div', { class: 'acts' }, letIn(ban.member))))));

  const draw = () => {
    if (tab === TABS.length && !reports) tab = 0;
    const tabs = [...TABS.map(([name, statuses]) => [name, items.filter(x => statuses.includes(x.status)).length]), reports && ['Bildirimler', openReports().length]];
    $('tabs').replaceChildren(...tabs.filter(Boolean).map(([name, count], i) => el('button', { type: 'button', 'aria-pressed': String(i === tab), onclick: () => { tab = i; editing = null; draw(); } },
      document.createTextNode(name), el('span', { text: count }))));
    if (tab === TABS.length) return drawReports();
    const [, statuses, empty] = TABS[tab];
    const shown = items.filter(i => statuses.includes(i.status))
      .sort((a, b) => statuses.indexOf(a.status) - statuses.indexOf(b.status) || (a.status === 'pending' ? 0 : b.votes - a.votes) || b.created_at.localeCompare(a.created_at));
    $('list').replaceChildren(...(shown.length ? shown.map(row) : [el('div', { class: 'quiet' }, el('p', { text: empty }))]));
  };

  document.addEventListener('DOMContentLoaded', () => {
    $('door').addEventListener('submit', e => { e.preventDefault(); key = $('key').value.trim(); enter(); });
    $('leave').addEventListener('click', () => leave());
    $('add').addEventListener('click', () => {
      if ($('new').firstChild) return $('new').replaceChildren();
      const form = editor({}, 'planned', () => $('new').replaceChildren());
      $('new').replaceChildren(form); form.elements.title_tr.focus();
    });
    $('themebtn').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('lumen-theme', next); } catch {}
    });
    // Coming back to the tab brings the new requests, unless something is being typed.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && key && !editing && !$('new').firstChild) refresh().catch(() => {}); });
    addEventListener('hashchange', () => { if (atReports() && !editing) { tab = TABS.length; if (key) refresh().catch(() => {}); } });
    if (key) enter(); else leave();
  });
})();
