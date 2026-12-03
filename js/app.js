/* Produtivo — app (estado, lista, captura por voz/texto) */
(() => {
  'use strict';
  const { parse, CATEGORIES } = window.ProdutivoParser;
  const $ = (s) => document.querySelector(s);
  const STORE = 'produtivo.v1';

  // ------------------------------------------------------------ estado
  let state = load();
  let filter = 'pending';
  let undoFn = null;

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || { items: [] }; } catch { return { items: [] }; }
  }
  function save() { localStorage.setItem(STORE, JSON.stringify(state)); }
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const haptic = (p = 12) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ------------------------------------------------------------ cabeçalho
  function renderHeader() {
    const d = new Date();
    $('#date').textContent = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function relTime(ts) {
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return 'agora';
    if (m < 60) return `há ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'ontem' : `há ${d} dias`;
  }

  // ------------------------------------------------------------ progresso
  let lastPct = -1;
  function renderProgress() {
    const total = state.items.length;
    const done = state.items.filter((i) => i.done).length;
    const pending = total - done;
    const pct = total ? Math.round((done / total) * 100) : 0;
    $('#ring-fill').style.strokeDashoffset = 326.7 * (1 - pct / 100);
    animateNumber($('#ring-pct'), pct);
    let big, small;
    if (!total) { big = 'Nada listado ainda'; small = 'Toque no microfone e comece a varredura.'; }
    else if (!done) { big = `${pending} ${pending === 1 ? 'coisa' : 'coisas'} pra arrumar`; small = 'Uma de cada vez. Comece pela mais fácil.'; }
    else if (!pending) { big = 'Tudo no lugar ✨'; small = `${done} ${done === 1 ? 'item resolvido' : 'itens resolvidos'}. Que espaço bom.`; }
    else if (pct < 50) { big = `${done} de ${total} no lugar`; small = 'Já começou — o resto vem no embalo.'; }
    else { big = `${done} de ${total} no lugar`; small = pending === 1 ? 'Falta só uma!' : `Faltam ${pending}. Tá ficando bonito.`; }
    $('#progress-big').textContent = big;
    $('#progress-small').textContent = small;
    const card = $('#progress-card');
    card.classList.toggle('complete', total > 0 && !pending);
    if (lastPct !== -1 && pct > lastPct) { card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop'); }
    lastPct = pct;

    $('#count-pending').textContent = pending;
    $('#count-done').textContent = done;
    $('#count-all').textContent = total;
  }

  function animateNumber(el, to) {
    const from = +el.textContent || 0;
    if (from === to) return;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 700);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ------------------------------------------------------------ lista
  const seen = new Set(state.items.map((i) => i.id));
  const CAT_ORDER = Object.keys(CATEGORIES);

  function renderList() {
    const list = $('#list');
    let items = state.items.slice();
    if (filter === 'pending') items = items.filter((i) => !i.done);
    if (filter === 'done') items = items.filter((i) => i.done);

    const empty = $('#empty');
    if (!items.length) {
      list.innerHTML = '';
      empty.hidden = false;
      if (!state.items.length) {
        $('#empty-title').textContent = 'Seu espaço, em lista.';
        $('#empty-text').innerHTML = 'Toque no microfone, olhe em volta e vá falando: <em>“roupa na cadeira, fone fora do lugar, relógio sem carregar…”</em>';
      } else if (filter === 'pending') {
        $('#empty-title').textContent = 'Nada pendente.';
        $('#empty-text').innerHTML = 'Tudo que você listou está resolvido. Bateu o olho em algo novo? <em>Fala aí.</em>';
      } else {
        $('#empty-title').textContent = 'Nada feito ainda.';
        $('#empty-text').innerHTML = 'Marque um item como feito e ele aparece aqui.';
      }
      return;
    }
    empty.hidden = true;

    const groups = new Map();
    for (const it of items) {
      const c = CATEGORIES[it.cat] ? it.cat : 'outros';
      if (!groups.has(c)) groups.set(c, []);
      groups.get(c).push(it);
    }
    const ordered = [...groups.entries()].sort((a, b) => CAT_ORDER.indexOf(a[0]) - CAT_ORDER.indexOf(b[0]));

    list.innerHTML = '';
    for (const [cat, arr] of ordered) {
      arr.sort((a, b) => (a.done - b.done) || (filter === 'done' ? (b.doneAt || 0) - (a.doneAt || 0) : a.createdAt - b.createdAt));
      const g = document.createElement('div');
      g.className = 'group';
      const info = CATEGORIES[cat];
      const pend = arr.filter((x) => !x.done).length;
      g.innerHTML = `<p class="group-head">${info.label} <span class="gcount">· ${filter === 'all' ? `${arr.length - pend}/${arr.length}` : arr.length}</span></p><div class="group-body"></div>`;
      const body = g.querySelector('.group-body');
      arr.forEach((it, idx) => body.appendChild(itemEl(it, info, idx)));
      list.appendChild(g);
    }
  }

  function itemEl(it, info, idx) {
    const wrap = document.createElement('div');
    wrap.className = 'item-wrap';
    wrap.dataset.id = it.id;
    const notes = (it.notes || []).map((n) => `<span class="note">${esc(n)}</span>`).join('');
    const meta = `${it.maybe ? '<span class="maybe-tag">talvez</span>' : ''}${notes}<span class="when">${it.done ? 'feito ' + relTime(it.doneAt) : relTime(it.createdAt)}</span>`;
    wrap.innerHTML = `
      <div class="item-del">Apagar</div>
      <div class="item ${it.done ? 'done' : ''}">
        <div class="emoji" style="--h:${info.hue}">${it.emoji || info.emoji}</div>
        <div class="item-main">
          <p class="item-title">${esc(it.title)}</p>
          <p class="item-meta">${meta}</p>
        </div>
        <button class="check" aria-label="${it.done ? 'Desmarcar' : 'Marcar como feito'}" aria-pressed="${it.done}">
          <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
        </button>
      </div>`;
    const row = wrap.querySelector('.item');
    if (!seen.has(it.id)) {
      row.classList.add('enter');
      row.style.animationDelay = Math.min(idx, 8) * 45 + 'ms';
      seen.add(it.id);
    }
    wrap.querySelector('.check').addEventListener('click', (e) => { e.stopPropagation(); toggle(it.id, row); });
    wrap.querySelector('.emoji').addEventListener('click', () => toggle(it.id, row));
    const title = wrap.querySelector('.item-title');
    title.addEventListener('click', () => { if (!row.dataset.dragged) editTitle(it.id, title); });
    attachSwipe(row, it.id);
    return wrap;
  }

  function toggle(id, row) {
    const it = state.items.find((i) => i.id === id);
    if (!it) return;
    it.done = !it.done;
    it.doneAt = it.done ? Date.now() : null;
    save();
    haptic(it.done ? [10, 40, 18] : 8);
    row.classList.toggle('done', it.done);
    renderProgress();
    const leaves = (filter === 'pending' && it.done) || (filter === 'done' && !it.done);
    if (leaves) {
      setTimeout(() => row.classList.add('leaving'), 420);
      setTimeout(renderList, 820);
    } else {
      setTimeout(renderList, 600);
    }
    if (it.done && !state.items.some((i) => !i.done)) setTimeout(() => toast('Tudo no lugar. Mandou bem ✨'), 700);
  }

  function editTitle(id, el) {
    const it = state.items.find((i) => i.id === id);
    if (!it || it.done) return;
    el.contentEditable = 'true';
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    const finish = () => {
      el.contentEditable = 'false';
      const v = el.textContent.trim();
      if (v && v !== it.title) { it.title = v; it.maybe = false; save(); }
      else el.textContent = it.title;
      el.removeEventListener('blur', finish);
      renderList();
    };
    el.addEventListener('blur', finish);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
  }

  function attachSwipe(row, id) {
    let x0 = 0, y0 = 0, dx = 0, active = false, locked = null;
    row.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.check') || row.querySelector('[contenteditable="true"]')) return;
      x0 = e.clientX; y0 = e.clientY; dx = 0; active = true; locked = null; delete row.dataset.dragged;
    });
    row.addEventListener('pointermove', (e) => {
      if (!active) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (locked === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
        locked = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
        if (locked === 'x') { row.setPointerCapture(e.pointerId); row.classList.add('dragging'); row.parentElement.classList.add('swiping'); row.dataset.dragged = '1'; }
      }
      if (locked !== 'x') return;
      dx = Math.min(0, mx);
      row.style.transform = `translateX(${dx}px)`;
    });
    const end = () => {
      if (!active) return;
      active = false;
      row.classList.remove('dragging');
      if (locked === 'x' && dx < -96) {
        row.style.transform = 'translateX(-110%)';
        haptic(20);
        setTimeout(() => removeItem(id), 220);
      } else { row.style.transform = ''; setTimeout(() => row.parentElement && row.parentElement.classList.remove('swiping'), 300); }
      setTimeout(() => delete row.dataset.dragged, 50);
    };
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
  }

  function removeItem(id) {
    const idx = state.items.findIndex((i) => i.id === id);
    if (idx < 0) return;
    const [removed] = state.items.splice(idx, 1);
    save(); render();
    toast(`“${removed.title}” apagado`, () => { state.items.splice(idx, 0, removed); save(); render(); });
  }

  function render() { renderProgress(); renderList(); }

  // ------------------------------------------------------------ tabs
  document.querySelectorAll('.tab').forEach((t, i) => {
    t.addEventListener('click', () => {
      filter = t.dataset.filter;
      document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('is-active', x === t));
      $('#tab-pill').style.transform = `translateX(${i * 100}%)`;
      haptic(6);
      renderList();
    });
  });

  // ------------------------------------------------------------ toast
  let toastTimer;
  function toast(msg, undo) {
    const el = $('#toast');
    $('#toast-text').textContent = msg;
    const btn = $('#toast-action');
    undoFn = undo || null;
    btn.hidden = !undo;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); undoFn = null; }, undo ? 5000 : 2600);
  }
  $('#toast-action').addEventListener('click', () => { if (undoFn) undoFn(); undoFn = null; $('#toast').classList.remove('show'); });

  // ------------------------------------------------------------ menu
  function openSheet() { $('#sheet-backdrop').hidden = false; $('#sheet').classList.add('open'); $('#sheet').setAttribute('aria-hidden', 'false'); }
  function closeSheet() { $('#sheet').classList.remove('open'); $('#sheet-backdrop').hidden = true; $('#sheet').setAttribute('aria-hidden', 'true'); }
  $('#menu-btn').addEventListener('click', openSheet);
  $('#sheet-backdrop').addEventListener('click', closeSheet);

  function snapshot() { return JSON.parse(JSON.stringify(state.items)); }
  function restoreWith(snap) { return () => { state.items = snap; save(); render(); }; }

  $('#act-clear-done').addEventListener('click', () => {
    closeSheet();
    const n = state.items.filter((i) => i.done).length;
    if (!n) return toast('Nenhum item feito pra limpar');
    const snap = snapshot();
    state.items = state.items.filter((i) => !i.done); save(); render();
    toast(`${n} ${n === 1 ? 'item limpo' : 'itens limpos'}`, restoreWith(snap));
  });
  $('#act-check-all').addEventListener('click', () => {
    closeSheet();
    const snap = snapshot();
    state.items.forEach((i) => { if (!i.done) { i.done = true; i.doneAt = Date.now(); } });
    save(); render(); toast('Tudo marcado como feito', restoreWith(snap));
  });
  $('#act-reset').addEventListener('click', () => {
    closeSheet();
    if (!state.items.length) return;
    const snap = snapshot();
    state.items = []; save(); render(); toast('Lista apagada', restoreWith(snap));
  });

  $('#sweep-btn').addEventListener('click', () => {
    const n = state.items.filter((i) => i.done).length;
    if (n) {
      const snap = snapshot();
      state.items = state.items.filter((i) => !i.done); save(); render();
      toast(`Nova varredura — ${n} ${n === 1 ? 'feito arquivado' : 'feitos arquivados'}`, restoreWith(snap));
    }
    openCapture(SR ? 'voice' : 'text');
  });

  // ------------------------------------------------------------ captura
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const cap = $('#capture');
  let mode = 'voice';
  let rec = null;
  let wantListening = false;
  let finalText = '';
  let interimText = '';
  let parsed = [];
  const excluded = new Set();
  const touched = new Set();
  let waveTimer = null;
  let energy = 0;

  function openCapture(m) {
    finalText = ''; interimText = ''; parsed = []; excluded.clear(); touched.clear();
    $('#t-final').textContent = ''; $('#t-interim').textContent = ''; $('#cap-input').value = '';
    $('#transcript').classList.add('blank');
    $('#chips').innerHTML = '';
    updateFound();
    cap.classList.add('open');
    cap.setAttribute('aria-hidden', 'false');
    setMode(m);
    haptic(14);
  }

  function closeCapture() {
    stopListening();
    cap.classList.remove('open', 'listening', 'paused', 'typing');
    cap.setAttribute('aria-hidden', 'true');
    $('#cap-input').blur();
  }

  function setMode(m) {
    mode = m;
    const typing = m === 'text';
    cap.classList.toggle('typing', typing);
    $('#transcript').hidden = typing;
    $('#cap-input').hidden = !typing;
    $('#cap-toggle').hidden = typing;
    document.querySelector('.cap-actions').style.gridTemplateColumns = typing ? '1fr' : '';
    $('#cap-mode').textContent = typing ? 'Voz' : 'Teclado';
    $('#cap-mode').hidden = typing && !SR;
    if (typing) {
      stopListening();
      $('#cap-status-text').textContent = 'Digitando';
      $('#cap-hint').textContent = SR
        ? 'Escreva do jeito que vier, separando por vírgula ou linha.'
        : 'Seu navegador não libera voz aqui — use o microfone do teclado pra ditar, ou escreva separando por vírgula.';
      const ta = $('#cap-input');
      const spoken = [finalText, interimText].filter(Boolean).join(', ');
      ta.value = [spoken, ta.value.trim()].filter(Boolean).join(', ');
      finalText = ''; interimText = '';
      $('#t-final').textContent = ''; $('#t-interim').textContent = '';
      setTimeout(() => ta.focus(), 350);
      reparse();
    } else {
      $('#cap-hint').textContent = 'Olhe em volta e vá falando o que está fora do lugar. Sem pressa, sem limite.';
      const typed = $('#cap-input').value.trim();
      if (typed) finalText = [finalText, typed].filter(Boolean).join(', ');
      $('#cap-input').value = '';
      $('#t-final').textContent = finalText ? finalText + ' ' : '';
      $('#transcript').classList.toggle('blank', !finalText);
      startListening();
    }
  }

  function startListening() {
    if (!SR) { setMode('text'); return; }
    wantListening = true;
    cap.classList.add('listening'); cap.classList.remove('paused');
    $('#cap-status-text').textContent = 'Ouvindo…';
    $('#cap-toggle').textContent = 'Pausar';
    if (!rec) {
      rec = new SR();
      rec.lang = 'pt-BR';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText = (finalText ? finalText + ', ' : '') + r[0].transcript.trim();
          else interim += r[0].transcript;
        }
        interimText = interim;
        energy = 1;
        $('#t-final').textContent = finalText ? finalText + ' ' : '';
        $('#t-interim').textContent = interimText;
        $('#transcript').classList.toggle('blank', !finalText && !interimText);
        reparse();
        const body = document.querySelector('.capture-body');
        body.scrollTop = body.scrollHeight;
      };
      rec.onspeechstart = () => { energy = 1; };
      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          wantListening = false;
          toast('Sem permissão de microfone — usando o teclado');
          setMode('text');
        } else if (e.error === 'network') {
          wantListening = false;
          toast('Voz precisa de internet. Usando o teclado.');
          setMode('text');
        }
      };
      rec.onend = () => {
        // O Chrome encerra após silêncio — reinicia enquanto o usuário quiser
        if (interimText) { finalText = (finalText ? finalText + ', ' : '') + interimText.trim(); interimText = ''; reparse(); }
        if (wantListening) { try { rec.start(); } catch {} }
        else cap.classList.remove('listening');
      };
    }
    try { rec.start(); } catch {}
    startWave();
  }

  function stopListening() {
    wantListening = false;
    if (rec) { try { rec.stop(); } catch {} }
    cap.classList.remove('listening');
    stopWave();
  }

  function pauseResume() {
    if (wantListening) {
      stopListening();
      cap.classList.add('paused');
      $('#cap-status-text').textContent = 'Pausado';
      $('#cap-toggle').textContent = 'Continuar';
    } else {
      startListening();
    }
    haptic(8);
  }

  function startWave() {
    stopWave();
    const bars = [...document.querySelectorAll('#wave i')];
    let t = 0;
    waveTimer = setInterval(() => {
      t += 1;
      energy = Math.max(0.18, energy * 0.9);
      bars.forEach((b, i) => {
        const mid = 1 - Math.abs(i - (bars.length - 1) / 2) / (bars.length / 2);
        const n = (Math.sin(t * 0.5 + i * 0.9) + 1) / 2;
        const h = 6 + (8 + 30 * mid) * energy * (0.45 + 0.55 * n * Math.random());
        b.style.height = h.toFixed(1) + 'px';
      });
    }, 90);
  }
  function stopWave() { clearInterval(waveTimer); waveTimer = null; }

  function currentText() {
    return mode === 'text' ? $('#cap-input').value : [finalText, interimText].filter(Boolean).join(', ');
  }

  function reparse() {
    parsed = parse(currentText(), { existing: state.items });
    for (const p of parsed) if (p.duplicate && !touched.has(p.key)) excluded.add(p.key);
    renderChips();
  }

  function renderChips() {
    const ul = $('#chips');
    const keys = new Set(parsed.map((p) => p.key));
    // remove os que sumiram (ex: correção "não, livro")
    [...ul.children].forEach((li) => { if (!keys.has(li.dataset.key)) li.remove(); });
    parsed.forEach((p, idx) => {
      let li = ul.querySelector(`[data-key="${CSS.escape(p.key)}"]`);
      if (!li) {
        li = document.createElement('li');
        li.className = 'chip';
        li.dataset.key = p.key;
        li.addEventListener('click', () => {
          touched.add(p.key);
          if (excluded.has(p.key)) excluded.delete(p.key); else excluded.add(p.key);
          haptic(6);
          renderChips();
        });
        haptic(5);
      }
      const subs = [];
      if (p.duplicate) subs.push('<span class="tag">já está na lista</span>');
      else if (p.maybe) subs.push('<span class="tag">talvez</span> · toque pra tirar');
      if (p.notes.length) subs.push(esc(p.notes.join(' · ')));
      if (p.count > 1) subs.push(`falado ${p.count}×`);
      li.innerHTML = `
        <span class="c-emoji">${p.emoji}</span>
        <span class="c-main"><div class="c-title">${esc(p.title)}</div>${subs.length ? `<div class="c-sub">${subs.join(' · ')}</div>` : ''}</span>
        <span class="c-tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>`;
      li.classList.toggle('off', excluded.has(p.key));
      if (ul.children[idx] !== li) ul.insertBefore(li, ul.children[idx] || null);
    });
    updateFound();
  }

  function updateFound() {
    const n = parsed.length;
    const sel = parsed.filter((p) => !excluded.has(p.key)).length;
    $('#found-count').textContent = n;
    $('#found-label').textContent = n === 1 ? 'item reconhecido' : 'itens reconhecidos';
    $('#cap-done-n').textContent = sel;
    $('#cap-done').disabled = !sel;
  }

  function commit() {
    if (interimText) { finalText = (finalText ? finalText + ', ' : '') + interimText; interimText = ''; reparse(); }
    const chosen = parsed.filter((p) => !excluded.has(p.key));
    if (!chosen.length) return;
    const now = Date.now();
    chosen.forEach((p, i) => {
      state.items.push({
        id: uid(), title: p.title, emoji: p.emoji, cat: p.cat, notes: p.notes, maybe: !!p.maybe,
        done: false, createdAt: now + i, doneAt: null,
      });
    });
    save();
    closeCapture();
    if (filter === 'done') document.querySelector('#tab-pending').click();
    setTimeout(() => {
      render();
      toast(`${chosen.length} ${chosen.length === 1 ? 'item adicionado' : 'itens adicionados'} à lista`);
      haptic([10, 30, 10]);
    }, 300);
  }

  $('#mic-btn').addEventListener('click', () => openCapture(SR ? 'voice' : 'text'));
  $('#type-btn').addEventListener('click', () => openCapture('text'));
  $('#cap-close').addEventListener('click', closeCapture);
  $('#cap-toggle').addEventListener('click', pauseResume);
  $('#cap-mode').addEventListener('click', () => setMode(mode === 'voice' ? 'text' : 'voice'));
  $('#cap-done').addEventListener('click', commit);
  $('#cap-input').addEventListener('input', reparse);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (cap.classList.contains('open')) closeCapture(); else closeSheet(); }
  });

  // ------------------------------------------------------------ boot
  renderHeader();
  render();
  setInterval(() => { if (!cap.classList.contains('open') && !document.querySelector('[contenteditable="true"]')) renderList(); }, 60000);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
