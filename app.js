/**
 * Casa Dashboard
 * - Agenda del día (con personas y recordatorios)
 * - Clima (Open-Meteo)
 * - Lista de compras
 * - Notas de la casa
 * - Noticias del mundo (RSS)
 */
(() => {
  'use strict';

  // --------------------------------------------------
  // Utilidades
  // --------------------------------------------------
  const STORAGE = {
    agenda: 'casa-dashboard-agenda-v2',
    agendaOld: 'casa-dashboard-agenda-v1',
    filter: 'casa-dashboard-filter-v1',
    people: 'casa-dashboard-people-v1',
    selectedPerson: 'casa-dashboard-selected-person-v1',
    shopping: 'casa-dashboard-shopping-v1',
    notes: 'casa-dashboard-notes-v1',
    weather: 'casa-dashboard-weather-location-v1',
    notified: 'casa-dashboard-notified-v1',
    chat: 'casa-dashboard-chat-v1'
  };

  const $ = (id) => document.getElementById(id);

  function pad(n) { return String(n).padStart(2, '0'); }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function formatDateLong(date) {
    return new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  }
  function formatDateShort(date) {
    return new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  }
  function formatTime(date) {
    return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  }
  function formatDateTime(date) {
    return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  }
  function relativeTime(dateStr) {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const diffMs = now - d;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);
    if (diffMin < 0) return 'En breve';
    if (diffMin < 1) return 'Hace un momento';
    if (diffMin < 60) return `Hace ${diffMin} min`;
    if (diffHr < 24) return `Hace ${diffHr} h`;
    if (diffDay === 1) return 'Ayer';
    if (diffDay < 7) return `Hace ${diffDay} días`;
    return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(d);
  }
  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function uid() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function safeURL(url) {
    try { const u = new URL(url, window.location.href); if (u.protocol === 'http:' || u.protocol === 'https:') return u.href; } catch (_) {}
    return '#';
  }
  function stripHTML(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    return (tmp.textContent || tmp.innerText || '').replace(/\s+/g, ' ').trim();
  }
  function truncate(str, n) { const s = (str || '').trim(); return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…'; }
  function loadJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
  }
  function saveJSON(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

  // --------------------------------------------------
  // Sync (Firebase Realtime Database) opcional
  // --------------------------------------------------
  let db = null;
  let syncEnabled = false;

  function hasRealFirebaseConfig() {
    const c = window.FIREBASE_CONFIG || {};
    return c.apiKey && !String(c.apiKey).includes('PEGA_AQUI') && c.databaseURL && !String(c.databaseURL).includes('PEGA_AQUI');
  }

  function initSync() {
    try {
      if (!hasRealFirebaseConfig()) return false;
      if (!window.firebase) return false;
      if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      db = firebase.database();
      syncEnabled = true;
      return true;
    } catch (err) {
      console.warn('[Sync] No se pudo iniciar Firebase:', err);
      syncEnabled = false;
      db = null;
      return false;
    }
  }

  function setSyncStatus() {
    const note = document.querySelector('.chat-note');
    if (!note) return;
    if (syncEnabled) {
      note.textContent = 'Chat sincronizado en tiempo real entre dispositivos (Firebase).';
      note.style.color = '#5F7F67';
    } else {
      note.textContent = 'Nota: este chat se guarda en este navegador/dispositivo. Para verlo en otros dispositivos hay que configurar Firebase en firebase-config.js.';
    }
  }

  // --------------------------------------------------
  // Reloj
  // --------------------------------------------------
  function startClock() {
    const timeEl = $('clockTime');
    const dateEl = $('clockDate');
    const footerDate = $('footerDate');
    function tick() {
      const now = new Date();
      timeEl.textContent = formatTime(now);
      dateEl.textContent = formatDateLong(now);
      footerDate.textContent = now.getFullYear();
    }
    tick();
    setInterval(tick, 15000);
  }

  // --------------------------------------------------
  // Personas
  // --------------------------------------------------
  const PERSON_COLORS = ['#7E9C89', '#C98B7D', '#8499AA', '#C2A06A', '#8C8BA5', '#A6A07A'];
  let people = [];
  let selectedPersonId = 'all'; // 'all' or person id

  function defaultPeople() {
    return [
      { id: uid(), name: 'Familia', color: PERSON_COLORS[0] },
      { id: uid(), name: 'Yo', color: PERSON_COLORS[1] }
    ];
  }

  function loadPeople() {
    const saved = loadJSON(STORAGE.people, null);
    if (Array.isArray(saved) && saved.length > 0) {
      people = saved.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string').map(p => ({
        id: p.id,
        name: p.name.slice(0, 30),
        color: typeof p.color === 'string' ? p.color : PERSON_COLORS[0]
      }));
    }
    if (people.length === 0) {
      people = defaultPeople();
      savePeople();
    }
    const savedSel = localStorage.getItem(STORAGE.selectedPerson);
    if (savedSel === 'all' || people.some(p => p.id === savedSel)) selectedPersonId = savedSel;
    else selectedPersonId = 'all';
  }

  function savePeople() { saveJSON(STORAGE.people, people); }
  function saveSelectedPerson() { localStorage.setItem(STORAGE.selectedPerson, selectedPersonId); }
  function getPerson(id) { return people.find(p => p.id === id) || null; }
  function personName(id) { const p = getPerson(id); return p ? p.name : 'Sin asignar'; }
  function personColor(id) { const p = getPerson(id); return p ? p.color : '#B8B4AE'; }
  function ensurePersonExists(id) { return people.some(p => p.id === id) ? id : (people[0] ? people[0].id : ''); }

  function renderPeople() {
    const pills = $('peoplePills');
    const select = $('eventPerson');
    const allActive = selectedPersonId === 'all';
    const pillsHtml = [
      `<button type="button" class="person-pill ${allActive ? 'active' : ''}" data-person="all" aria-pressed="${allActive ? 'true' : 'false'}">
        <span class="person-dot" style="background:${allActive ? '#7E9C89' : '#CFCAC2'}"></span>
        <span>Todos</span>
      </button>`
    ].concat(people.map(p => {
      const active = selectedPersonId === p.id;
      return `
        <button type="button" class="person-pill ${active ? 'active' : ''}" data-person="${escapeHTML(p.id)}" aria-pressed="${active ? 'true' : 'false'}" title="${escapeHTML(p.name)}">
          <span class="person-dot" style="background:${escapeHTML(p.color)}"></span>
          <span>${escapeHTML(p.name)}</span>
          ${people.length > 1 ? `<span class="person-remove" data-remove-person="${escapeHTML(p.id)}" role="button" tabindex="0" aria-label="Quitar ${escapeHTML(p.name)}" title="Quitar">×</span>` : ''}
        </button>`;
    }));

    pills.innerHTML = pillsHtml.join('');

    // Select in form
    select.innerHTML = people.map(p => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.name)}</option>`).join('');
    // Default select to current selected person if specific, else first
    if (selectedPersonId !== 'all' && people.some(p => p.id === selectedPersonId)) {
      select.value = selectedPersonId;
    }
    // Keep chat person selector in sync
    const chatSelect = $('chatPerson');
    if (chatSelect) {
      const current = chatSelect.value;
      chatSelect.innerHTML = people.map(p => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.name)}</option>`).join('');
      if (current && people.some(p => p.id === current)) chatSelect.value = current;
      else if (selectedPersonId !== 'all' && people.some(p => p.id === selectedPersonId)) chatSelect.value = selectedPersonId;
    }

    // Bind pill clicks
    pills.querySelectorAll('[data-person]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (e.target.closest('[data-remove-person]')) return;
        selectedPersonId = btn.getAttribute('data-person');
        saveSelectedPerson();
        renderPeople();
        renderAgenda();
        renderReminders();
      });
    });
    pills.querySelectorAll('[data-remove-person]').forEach(btn => {
      const handler = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute('data-remove-person');
        removePerson(id);
      };
      btn.addEventListener('click', handler);
      btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') handler(e); });
    });
  }

  function addPerson(name, color) {
    const clean = (name || '').trim().slice(0, 30);
    if (!clean) return null;
    const p = { id: uid(), name: clean, color: color || PERSON_COLORS[people.length % PERSON_COLORS.length] };
    people.push(p);
    savePeople();
    renderPeople();
    return p;
  }

  function removePerson(id) {
    if (people.length <= 1) return;
    const p = getPerson(id);
    if (!p) return;
    const ok = confirm(`¿Quitar a "${p.name}" de la lista?\n\nLas actividades que ya tiene asignadas se mantendrán, pero aparecerán como "Sin asignar" si no reasignas.`);
    if (!ok) return;
    people = people.filter(x => x.id !== id);
    if (selectedPersonId === id) selectedPersonId = 'all';
    // Reassign orphan events to first person? Better keep id but show "Sin asignar"; or reassign. We'll reassign to first remaining.
    const fallback = people[0].id;
    events.forEach(ev => { if (ev.personId === id) ev.personId = fallback; });
    notes.forEach(n => { if (n.personId === id) n.personId = fallback; });
    savePeople();
    saveEvents();
    saveNotes();
    saveSelectedPerson();
    renderPeople();
    renderAgenda();
    renderNotes();
    renderReminders();
  }
  // --------------------------------------------------
  // Modal
  // --------------------------------------------------
  function openModal({ title, bodyHTML, footHTML }) {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = bodyHTML;
    $('modalFoot').innerHTML = footHTML;
    $('modalOverlay').hidden = false;
    // focus first input
    const first = $('modalBody').querySelector('input, textarea, select, button');
    if (first) first.focus();
  }
  function closeModal() {
    $('modalOverlay').hidden = true;
    $('modalBody').innerHTML = '';
    $('modalFoot').innerHTML = '';
  }
  function bindModal() {
    $('modalCloseBtn').addEventListener('click', closeModal);
    $('modalOverlay').addEventListener('click', (e) => {
      if (e.target === $('modalOverlay')) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('modalOverlay').hidden) closeModal();
    });
  }

  function openAddPersonModal() {
    const palette = PERSON_COLORS.map((c, i) => `
      <button type="button" class="color-swatch ${i === 0 ? 'selected' : ''}" data-color="${c}" style="background:${c}" aria-label="Color ${i + 1}"></button>
    `).join('');
    openModal({
      title: 'Agregar persona',
      bodyHTML: `
        <label class="field">
          <span class="field-label">Nombre</span>
          <input type="text" id="personNameInput" class="input" placeholder="Ej. Mamá, Papá, Ana..." maxlength="30" />
        </label>
        <div class="field">
          <span class="field-label">Color</span>
          <div class="color-options" id="personColorOptions">${palette}</div>
        </div>
      `,
      footHTML: `
        <button type="button" class="btn-ghost" id="cancelPersonBtn">Cancelar</button>
        <button type="button" class="btn-primary" id="savePersonBtn">Guardar</button>
      `
    });
    let chosen = PERSON_COLORS[0];
    $('personColorOptions').querySelectorAll('[data-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        chosen = btn.getAttribute('data-color');
        $('personColorOptions').querySelectorAll('[data-color]').forEach(b => b.classList.toggle('selected', b === btn));
      });
    });
    $('cancelPersonBtn').addEventListener('click', closeModal);
    $('savePersonBtn').addEventListener('click', () => {
      const name = $('personNameInput').value.trim();
      if (!name) { $('personNameInput').focus(); return; }
      const p = addPerson(name, chosen);
      if (p) { selectedPersonId = p.id; saveSelectedPerson(); renderPeople(); renderAgenda(); renderReminders(); }
      closeModal();
    });
    $('personNameInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); $('savePersonBtn').click(); }
    });
  }

  // --------------------------------------------------
  // Agenda
  // --------------------------------------------------
  let events = [];
  let currentFilter = 'today';

  function isValidEvent(e) {
    return e && typeof e === 'object' && typeof e.id === 'string' && typeof e.date === 'string' && typeof e.time === 'string' && typeof e.text === 'string';
  }

  function loadEvents() {
    let list = loadJSON(STORAGE.agenda, null);
    if (!Array.isArray(list)) {
      // migrate from v1
      const old = loadJSON(STORAGE.agendaOld, []);
      list = Array.isArray(old) ? old : [];
    }
    events = list.filter(isValidEvent).map(e => ({
      id: e.id,
      date: e.date,
      time: e.time,
      text: String(e.text).slice(0, 120),
      done: !!e.done,
      createdAt: e.createdAt || Date.now(),
      doneAt: e.doneAt || null,
      personId: e.personId || (people[0] ? people[0].id : ''),
      reminder: !!e.reminder
    }));
    // Ensure personIds valid
    events.forEach(e => { e.personId = ensurePersonExists(e.personId); });
    saveEvents();
  }

  function saveEvents() { saveJSON(STORAGE.agenda, events); }
  function loadFilter() {
    const saved = localStorage.getItem(STORAGE.filter);
    if (['today', 'all', 'pending', 'done'].includes(saved)) currentFilter = saved;
  }
  function saveFilter() { localStorage.setItem(STORAGE.filter, currentFilter); }

  function getFilteredEvents() {
    const today = todayISO();
    let list = events.slice();
    if (selectedPersonId !== 'all') list = list.filter(e => e.personId === selectedPersonId);
    if (currentFilter === 'today') list = list.filter(e => e.date === today);
    else if (currentFilter === 'pending') list = list.filter(e => !e.done);
    else if (currentFilter === 'done') list = list.filter(e => !!e.done);

    list.sort((a, b) => {
      const da = (a.date || '') + 'T' + (a.time || '00:00');
      const db = (b.date || '') + 'T' + (b.time || '00:00');
      if (da < db) return -1;
      if (da > db) return 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    return list;
  }

  function getTodayStats() {
    const today = todayISO();
    let list = events.filter(e => e.date === today);
    if (selectedPersonId !== 'all') list = list.filter(e => e.personId === selectedPersonId);
    const done = list.filter(e => e.done).length;
    return { total: list.length, done };
  }

  function formatEventDateLabel(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return dateStr;
    const today = new Date();
    const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
    const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
    const iso = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
    if (dateStr === iso(tomorrow)) return 'Mañana';
    if (dateStr === iso(yesterday)) return 'Ayer';
    return new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
  }

  function renderAgenda() {
    const listEl = $('agendaList');
    const emptyEl = $('agendaEmpty');
    const subtitleEl = $('agendaSubtitle');
    const progressLabel = $('progressLabel');
    const progressBar = $('progressBar');

    const items = getFilteredEvents();
    const stats = getTodayStats();
    const today = todayISO();
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const personLabel = selectedPersonId === 'all' ? '' : ` · ${personName(selectedPersonId)}`;
    subtitleEl.textContent = `Lo que tenemos programado para hoy${personLabel}, ${formatDateShort(new Date())}.`;

    progressLabel.textContent = `${stats.done}/${stats.total}`;
    const pct = stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100);
    progressBar.style.width = pct + '%';

    if (items.length === 0) {
      listEl.innerHTML = '';
      emptyEl.classList.add('show');
      emptyEl.querySelector('.empty-title').textContent =
        currentFilter === 'today' ? 'No hay nada agendado para hoy'
        : currentFilter === 'pending' ? 'No hay tareas pendientes'
        : currentFilter === 'done' ? 'No hay tareas completadas'
        : 'No hay actividades guardadas';
      emptyEl.querySelector('.empty-text').textContent =
        currentFilter === 'today'
          ? 'Agrega la primera actividad del día usando el formulario de arriba.'
          : 'Cambia el filtro o agrega una nueva actividad.';
      return;
    }

    emptyEl.classList.remove('show');
    listEl.innerHTML = items.map(ev => {
      const isDone = !!ev.done;
      const isToday = ev.date === today;
      let isPast = false;
      if (isToday && !isDone) {
        const [hh, mm] = ev.time.split(':').map(Number);
        const evMinutes = (hh || 0) * 60 + (mm || 0);
        isPast = evMinutes < nowMinutes - 1;
      }
      const classes = ['agenda-item'];
      if (isDone) classes.push('is-done');
      if (isPast) classes.push('is-past');
      const dateLabel = !isToday ? formatEventDateLabel(ev.date) : '';
      const pName = personName(ev.personId);
      const pColor = personColor(ev.personId);
      const showPerson = selectedPersonId === 'all';
      return `
        <li class="${classes.join(' ')}" data-id="${escapeHTML(ev.id)}">
          <div class="agenda-check">
            <button type="button" class="check-btn ${isDone ? 'checked' : ''}" data-action="toggle" data-id="${escapeHTML(ev.id)}" aria-label="${isDone ? 'Marcar como pendiente' : 'Marcar como hecha'}" aria-pressed="${isDone ? 'true' : 'false'}">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-9"/></svg>
            </button>
          </div>
          <div class="agenda-time"><time datetime="${escapeHTML(ev.date)}T${escapeHTML(ev.time)}">${escapeHTML(ev.time)}</time></div>
          <div class="agenda-body">
            <p class="agenda-text">${escapeHTML(ev.text)}</p>
            <div class="agenda-meta">
              ${showPerson ? `<span class="agenda-tag agenda-tag-person"><span class="person-dot" style="background:${escapeHTML(pColor)}"></span>${escapeHTML(pName)}</span>` : ''}
              ${ev.reminder ? `<span class="agenda-tag agenda-tag-reminder">🔔 Recordatorio</span>` : ''}
              ${dateLabel ? `<span class="agenda-tag agenda-tag-date">${escapeHTML(dateLabel)}</span>` : ''}
              ${isPast ? `<span class="agenda-tag agenda-tag-past">Hora pasada</span>` : ''}
            </div>
          </div>
          <div class="agenda-actions">
            <button type="button" class="icon-btn delete" data-action="delete" data-id="${escapeHTML(ev.id)}" aria-label="Eliminar actividad" title="Eliminar">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/><path d="M10 11v5M14 11v5"/>
              </svg>
            </button>
          </div>
        </li>`;
    }).join('');
  }

  function addEvent({ time, text, personId, reminder }) {
    const ev = {
      id: uid(),
      date: todayISO(),
      time,
      text: text.trim().slice(0, 120),
      done: false,
      createdAt: Date.now(),
      doneAt: null,
      personId: ensurePersonExists(personId),
      reminder: !!reminder
    };
    events.push(ev);
    saveEvents();
    renderAgenda();
    renderReminders();
    scheduleNotificationCheckSoon();
  }

  function toggleEvent(id) {
    const ev = events.find(e => e.id === id);
    if (!ev) return;
    ev.done = !ev.done;
    ev.doneAt = ev.done ? Date.now() : null;
    saveEvents();
    renderAgenda();
    renderReminders();
  }

  function deleteEvent(id) {
    const idx = events.findIndex(e => e.id === id);
    if (idx === -1) return;
    events.splice(idx, 1);
    saveEvents();
    renderAgenda();
    renderReminders();
  }

  function clearDoneToday() {
    const today = todayISO();
    const before = events.length;
    events = events.filter(e => !(e.date === today && e.done && (selectedPersonId === 'all' || e.personId === selectedPersonId)));
    if (events.length !== before) { saveEvents(); renderAgenda(); renderReminders(); }
  }
  function bindAgenda() {
    const form = $('agendaForm');
    const timeInput = $('eventTime');
    const textInput = $('eventText');
    const personSelect = $('eventPerson');
    const reminderInput = $('eventReminder');
    const listEl = $('agendaList');

    function setDefaultTime() {
      const now = new Date();
      now.setMinutes(now.getMinutes() + 30);
      const m = now.getMinutes();
      const rounded = m < 30 ? 30 : 60;
      if (rounded === 60) { now.setHours(now.getHours() + 1); now.setMinutes(0); }
      else { now.setMinutes(30); }
      timeInput.value = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    }
    setDefaultTime();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const time = timeInput.value;
      const text = textInput.value.trim();
      if (!time || !text) return;
      addEvent({ time, text, personId: personSelect.value, reminder: reminderInput.checked });
      textInput.value = '';
      reminderInput.checked = false;
      textInput.focus();
      setDefaultTime();
    });

    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      if (action === 'toggle') toggleEvent(id);
      if (action === 'delete') deleteEvent(id);
    });

    $('clearDoneBtn').addEventListener('click', clearDoneToday);

    document.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentFilter = btn.getAttribute('data-filter');
        saveFilter();
        document.querySelectorAll('.filter-btn[data-filter]').forEach(b => {
          const isActive = b.getAttribute('data-filter') === currentFilter;
          b.classList.toggle('active', isActive);
          b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
        renderAgenda();
      });
    });
    document.querySelectorAll('.filter-btn[data-filter]').forEach(b => {
      const isActive = b.getAttribute('data-filter') === currentFilter;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    $('addPersonBtn').addEventListener('click', openAddPersonModal);
  }

  // --------------------------------------------------
  // Lista de compras
  // --------------------------------------------------
  let shoppingItems = [];
  let shoppingRef = null;

  function normalizeShopping(list) {
    return Array.isArray(list) ? list.filter(x => x && typeof x.id === 'string' && typeof x.text === 'string').map(x => ({
      id: x.id, text: String(x.text).slice(0, 80), done: !!x.done, createdAt: x.createdAt || Date.now()
    })) : [];
  }

  function loadShopping() {
    shoppingItems = normalizeShopping(loadJSON(STORAGE.shopping, []));
  }
  function saveShopping() {
    saveJSON(STORAGE.shopping, shoppingItems);
    if (syncEnabled && shoppingRef) {
      shoppingRef.set(shoppingItems).catch((err) => console.warn('[Sync] shopping save error:', err));
    }
  }

  function bindShoppingSync() {
    if (!syncEnabled || !db) return;
    shoppingRef = db.ref('panel/shopping');
    shoppingRef.on('value', (snap) => {
      const val = snap.val();
      shoppingItems = normalizeShopping(Array.isArray(val) ? val : (val ? Object.values(val) : []));
      saveJSON(STORAGE.shopping, shoppingItems);
      renderShopping();
    });
  }

  function renderShopping() {
    const list = $('shoppingList');
    const empty = $('shoppingEmpty');
    const count = $('shoppingCount');
    const summary = $('shoppingSummary');
    const finishBtn = $('finishShoppingBtn');
    const pending = shoppingItems.filter(i => !i.done).length;
    const done = shoppingItems.length - pending;
    count.textContent = String(pending);

    if (summary) {
      if (shoppingItems.length === 0) summary.textContent = 'Sin artículos';
      else if (pending === 0) summary.textContent = `Compra finalizada · ${done} producto${done === 1 ? '' : 's'}`;
      else summary.textContent = `${pending} pendiente${pending === 1 ? '' : 's'} · ${done} comprado${done === 1 ? '' : 's'}`;
    }
    if (finishBtn) {
      finishBtn.disabled = pending === 0;
      finishBtn.textContent = pending === 0 && shoppingItems.length > 0 ? 'Compra finalizada' : 'Finalizar compra';
    }

    if (shoppingItems.length === 0) {
      list.innerHTML = '';
      empty.classList.add('show');
      return;
    }
    empty.classList.remove('show');
    const sorted = shoppingItems.slice().sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    list.innerHTML = sorted.map(item => `
      <li class="checklist-item ${item.done ? 'is-done' : ''}">
        <button type="button" class="check-btn ${item.done ? 'checked' : ''}" data-shop-toggle="${escapeHTML(item.id)}" aria-label="${item.done ? 'Marcar como pendiente' : 'Marcar como comprado'}" aria-pressed="${item.done ? 'true' : 'false'}">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-9"/></svg>
        </button>
        <span class="checklist-label">${escapeHTML(item.text)}</span>
        <button type="button" class="icon-btn delete" data-shop-delete="${escapeHTML(item.id)}" aria-label="Eliminar" title="Eliminar">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </li>
    `).join('');
  }

  function bindShopping() {
    $('shoppingForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('shoppingInput');
      const text = input.value.trim();
      if (!text) return;
      shoppingItems.push({ id: uid(), text: text.slice(0, 80), done: false, createdAt: Date.now() });
      saveShopping();
      renderShopping();
      input.value = '';
      input.focus();
    });
    $('shoppingList').addEventListener('click', (e) => {
      const toggle = e.target.closest('[data-shop-toggle]');
      const del = e.target.closest('[data-shop-delete]');
      if (toggle) {
        const id = toggle.getAttribute('data-shop-toggle');
        const item = shoppingItems.find(x => x.id === id);
        if (item) { item.done = !item.done; saveShopping(); renderShopping(); }
      }
      if (del) {
        const id = del.getAttribute('data-shop-delete');
        shoppingItems = shoppingItems.filter(x => x.id !== id);
        saveShopping();
        renderShopping();
      }
    });
    $('clearBoughtBtn').addEventListener('click', () => {
      const before = shoppingItems.length;
      shoppingItems = shoppingItems.filter(x => !x.done);
      if (shoppingItems.length !== before) { saveShopping(); renderShopping(); }
    });

    const finishBtn = $('finishShoppingBtn');
    if (finishBtn) {
      finishBtn.addEventListener('click', () => {
        const pending = shoppingItems.filter(x => !x.done);
        if (pending.length === 0) return;
        shoppingItems.forEach(x => { x.done = true; });
        saveShopping();
        renderShopping();
      });
    }
  }

  // --------------------------------------------------
  // Notas
  // --------------------------------------------------
  let notes = [];

  function loadNotes() {
    const list = loadJSON(STORAGE.notes, []);
    notes = Array.isArray(list) ? list.filter(n => n && typeof n.id === 'string' && typeof n.text === 'string').map(n => ({
      id: n.id,
      text: String(n.text).slice(0, 1000),
      personId: ensurePersonExists(n.personId || ''),
      createdAt: n.createdAt || Date.now(),
      updatedAt: n.updatedAt || n.createdAt || Date.now()
    })) : [];
  }
  function saveNotes() { saveJSON(STORAGE.notes, notes); }

  function renderNotes() {
    const list = $('notesList');
    const empty = $('notesEmpty');
    if (notes.length === 0) {
      list.innerHTML = '';
      empty.classList.add('show');
      return;
    }
    empty.classList.remove('show');
    const sorted = notes.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    list.innerHTML = sorted.map(note => {
      const pName = personName(note.personId);
      const pColor = personColor(note.personId);
      const date = formatDateTime(new Date(note.updatedAt || note.createdAt));
      return `
        <article class="note-card">
          <div class="note-card-head">
            <div>
              <p class="note-author"><span class="person-dot" style="background:${escapeHTML(pColor)}"></span>${escapeHTML(pName)}</p>
              <p class="note-date">${escapeHTML(date)}</p>
            </div>
            <div class="note-actions">
              <button type="button" class="icon-btn" data-note-edit="${escapeHTML(note.id)}" aria-label="Editar nota" title="Editar">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
              </button>
              <button type="button" class="icon-btn delete" data-note-delete="${escapeHTML(note.id)}" aria-label="Eliminar nota" title="Eliminar">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg>
              </button>
            </div>
          </div>
          <p class="note-text">${escapeHTML(note.text)}</p>
        </article>`;
    }).join('');
  }

  function openNoteModal(existingId) {
    const existing = existingId ? notes.find(n => n.id === existingId) : null;
    const selectedPerson = existing ? existing.personId : (selectedPersonId !== 'all' ? selectedPersonId : (people[0] ? people[0].id : ''));
    const options = people.map(p => `<option value="${escapeHTML(p.id)}" ${p.id === selectedPerson ? 'selected' : ''}>${escapeHTML(p.name)}</option>`).join('');
    openModal({
      title: existing ? 'Editar nota' : 'Nueva nota',
      bodyHTML: `
        <label class="field">
          <span class="field-label">¿Quién escribe?</span>
          <select id="notePersonInput" class="input input-select">${options}</select>
        </label>
        <label class="field">
          <span class="field-label">Nota</span>
          <textarea id="noteTextInput" class="input" placeholder="Ej. Recordar pagar la luz, comprar bombillos..." maxlength="1000">${existing ? escapeHTML(existing.text) : ''}</textarea>
        </label>
        <p class="help-text">Las notas se guardan en este navegador para que todos en casa las vean en este panel.</p>
      `,
      footHTML: `
        <button type="button" class="btn-ghost" id="cancelNoteBtn">Cancelar</button>
        <button type="button" class="btn-primary" id="saveNoteBtn">Guardar</button>
      `
    });
    $('cancelNoteBtn').addEventListener('click', closeModal);
    $('saveNoteBtn').addEventListener('click', () => {
      const text = $('noteTextInput').value.trim();
      const personId = $('notePersonInput').value;
      if (!text) { $('noteTextInput').focus(); return; }
      if (existing) {
        existing.text = text.slice(0, 1000);
        existing.personId = ensurePersonExists(personId);
        existing.updatedAt = Date.now();
      } else {
        notes.push({ id: uid(), text: text.slice(0, 1000), personId: ensurePersonExists(personId), createdAt: Date.now(), updatedAt: Date.now() });
      }
      saveNotes();
      renderNotes();
      closeModal();
    });
  }

  function bindNotes() {
    $('addNoteBtn').addEventListener('click', () => openNoteModal(null));
    $('notesList').addEventListener('click', (e) => {
      const edit = e.target.closest('[data-note-edit]');
      const del = e.target.closest('[data-note-delete]');
      if (edit) openNoteModal(edit.getAttribute('data-note-edit'));
      if (del) {
        const id = del.getAttribute('data-note-delete');
        notes = notes.filter(n => n.id !== id);
        saveNotes();
        renderNotes();
      }
    });
  }
  // --------------------------------------------------
  // Recordatorios
  // --------------------------------------------------
  let notifiedMap = {}; // { "YYYY-MM-DD": { "eventId": timestamp } }
  let notificationCheckTimer = null;

  function loadNotified() {
    const data = loadJSON(STORAGE.notified, {});
    notifiedMap = (data && typeof data === 'object') ? data : {};
    // keep only today and yesterday to avoid growth
    const today = todayISO();
    const yesterday = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })();
    const cleaned = {};
    if (notifiedMap[yesterday]) cleaned[yesterday] = notifiedMap[yesterday];
    if (notifiedMap[today]) cleaned[today] = notifiedMap[today];
    notifiedMap = cleaned;
    saveNotified();
  }
  function saveNotified() { saveJSON(STORAGE.notified, notifiedMap); }
  function wasNotified(eventId, date) { return !!(notifiedMap[date] && notifiedMap[date][eventId]); }
  function markNotified(eventId, date) {
    if (!notifiedMap[date]) notifiedMap[date] = {};
    notifiedMap[date][eventId] = Date.now();
    saveNotified();
  }

  function getTodayReminders() {
    const today = todayISO();
    return events
      .filter(e => e.date === today && e.reminder && !e.done)
      .filter(e => selectedPersonId === 'all' || e.personId === selectedPersonId)
      .sort((a, b) => a.time.localeCompare(b.time));
  }

  function renderReminders() {
    const list = $('remindersList');
    const empty = $('remindersEmpty');
    const items = getTodayReminders();
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    if (items.length === 0) {
      list.innerHTML = '';
      empty.classList.add('show');
      return;
    }
    empty.classList.remove('show');
    list.innerHTML = items.map(ev => {
      const [hh, mm] = ev.time.split(':').map(Number);
      const evMinutes = (hh || 0) * 60 + (mm || 0);
      const diff = evMinutes - nowMinutes;
      let badge = '';
      if (diff < 0) badge = '<span class="reminder-badge">Pasó</span>';
      else if (diff <= 10) badge = '<span class="reminder-badge soon">Pronto</span>';
      else if (diff <= 60) badge = `<span class="reminder-badge">En ${diff} min</span>`;
      const pName = personName(ev.personId);
      return `
        <li class="reminder-item">
          <div class="reminder-time">${escapeHTML(ev.time)}</div>
          <div class="reminder-body">
            <p class="reminder-title">${escapeHTML(ev.text)}</p>
            <p class="reminder-person">${escapeHTML(pName)}</p>
          </div>
          ${badge}
        </li>`;
    }).join('');
  }

  function showToast({ title, meta }) {
    const container = $('reminderToasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `
      <div class="toast-head">
        <div>
          <p class="toast-eyebrow">Recordatorio</p>
          <p class="toast-title">${escapeHTML(title)}</p>
          ${meta ? `<p class="toast-meta">${escapeHTML(meta)}</p>` : ''}
        </div>
        <button type="button" class="toast-close" aria-label="Cerrar aviso">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
    `;
    el.querySelector('.toast-close').addEventListener('click', () => el.remove());
    container.appendChild(el);
    setTimeout(() => { if (el.isConnected) el.remove(); }, 12000);
  }

  function playReminderSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = [660, 880];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.18 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + 0.24);
      });
      setTimeout(() => { ctx.close().catch(() => {}); }, 800);
    } catch (_) { /* ignore */ }
  }

  function sendBrowserNotification(title, body) {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      const n = new Notification(title, { body, silent: false });
      setTimeout(() => n.close(), 8000);
    } catch (_) { /* ignore */ }
  }

  function checkReminders() {
    const today = todayISO();
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    let triggered = 0;

    events.forEach(ev => {
      if (!ev.reminder || ev.done) return;
      if (ev.date !== today) return;
      if (wasNotified(ev.id, today)) return;
      const [hh, mm] = ev.time.split(':').map(Number);
      if (Number.isNaN(hh) || Number.isNaN(mm)) return;
      const evMinutes = hh * 60 + mm;
      const diff = nowMinutes - evMinutes;
      // Trigger when time has arrived, within a 20-minute grace window
      if (diff >= 0 && diff <= 20) {
        markNotified(ev.id, today);
        const pName = personName(ev.personId);
        const meta = `${ev.time} · ${pName}`;
        showToast({ title: ev.text, meta });
        sendBrowserNotification('Recordatorio: ' + ev.text, meta);
        triggered++;
      }
    });

    if (triggered > 0) playReminderSound();
    if (triggered > 0) renderReminders();
  }

  function scheduleNotificationCheckSoon() {
    // run a check shortly after adding an event
    setTimeout(checkReminders, 1000);
  }

  function bindReminders() {
    const btn = $('enableNotificationsBtn');
    const text = $('notificationStateText');

    function refreshPermissionUI() {
      if (!('Notification' in window)) {
        text.textContent = 'Este navegador no soporta notificaciones. Los avisos se mostrarán dentro del panel.';
        btn.disabled = true;
        btn.textContent = 'No disponible';
        return;
      }
      const p = Notification.permission;
      if (p === 'granted') {
        text.textContent = 'Notificaciones activadas. Te avisaremos aunque estés en otra pestaña.';
        btn.textContent = 'Activadas';
        btn.disabled = true;
      } else if (p === 'denied') {
        text.textContent = 'Las notificaciones están bloqueadas en el navegador. Puedes habilitarlas desde la configuración del sitio.';
        btn.textContent = 'Bloqueadas';
        btn.disabled = true;
      } else {
        text.textContent = 'Permite notificaciones para avisarte aunque estés en otra pestaña.';
        btn.textContent = 'Activar';
        btn.disabled = false;
      }
    }

    btn.addEventListener('click', async () => {
      if (!('Notification' in window)) return;
      try {
        const perm = await Notification.requestPermission();
        refreshPermissionUI();
        if (perm === 'granted') {
          sendBrowserNotification('Notificaciones activadas', 'Te avisaremos cuando llegue un recordatorio.');
        }
      } catch (_) {
        refreshPermissionUI();
      }
    });

    refreshPermissionUI();
  }
  // --------------------------------------------------
  // Clima (Open-Meteo, sin API key)
  // --------------------------------------------------
  const DEFAULT_LOCATION = {
    name: 'Santo Domingo',
    admin1: 'Distrito Nacional',
    country: 'República Dominicana',
    latitude: 18.4861,
    longitude: -69.9312,
    timezone: 'America/Santo_Domingo'
  };

  let weatherLocation = null;

  function loadWeatherLocation() {
    const saved = loadJSON(STORAGE.weather, null);
    if (saved && typeof saved.latitude === 'number' && typeof saved.longitude === 'number') {
      weatherLocation = saved;
    } else {
      weatherLocation = { ...DEFAULT_LOCATION };
      saveJSON(STORAGE.weather, weatherLocation);
    }
  }

  function weatherCodeInfo(code) {
    // WMO weather interpretation codes
    const map = {
      0: ['Despejado', 'clear'],
      1: ['Mayormente despejado', 'mostly-clear'],
      2: ['Parcialmente nublado', 'partly-cloudy'],
      3: ['Nublado', 'cloudy'],
      45: ['Niebla', 'fog'],
      48: ['Niebla con escarcha', 'fog'],
      51: ['Llovizna ligera', 'drizzle'],
      53: ['Llovizna', 'drizzle'],
      55: ['Llovizna intensa', 'drizzle'],
      56: ['Llovizna helada', 'drizzle'],
      57: ['Llovizna helada intensa', 'drizzle'],
      61: ['Lluvia ligera', 'rain'],
      63: ['Lluvia', 'rain'],
      65: ['Lluvia intensa', 'rain'],
      66: ['Lluvia helada', 'rain'],
      67: ['Lluvia helada intensa', 'rain'],
      71: ['Nieve ligera', 'snow'],
      73: ['Nieve', 'snow'],
      75: ['Nieve intensa', 'snow'],
      77: ['Granizo fino', 'snow'],
      80: ['Chubascos ligeros', 'rain'],
      81: ['Chubascos', 'rain'],
      82: ['Chubascos fuertes', 'rain'],
      85: ['Chubascos de nieve', 'snow'],
      86: ['Chubascos de nieve fuertes', 'snow'],
      95: ['Tormenta', 'storm'],
      96: ['Tormenta con granizo', 'storm'],
      99: ['Tormenta fuerte con granizo', 'storm']
    };
    return map[code] || ['Clima variable', 'cloudy'];
  }

  function weatherIconSVG(kind, isDay) {
    const day = isDay !== false;
    const icons = {
      clear: day
        ? '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.22 4.22l1.77 1.77M17.01 17.01l1.77 1.77M2 12h2.5M19.5 12H22M4.22 19.78l1.77-1.77M17.01 6.99l1.77-1.77"/></svg>'
        : '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 3.5A7.5 7.5 0 1 0 20.5 14a6 6 0 0 1-6-10.5Z"/><path d="M19 5h.01M17 8h.01" stroke-width="2"/></svg>',
      'mostly-clear': day
        ? '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3.5"/><path d="M9 2v1.5M9 14.5V16M3.5 9H2M16 9h-1.5M4.4 4.4l1.1 1.1M12.5 12.5l1.1 1.1M4.4 13.6l1.1-1.1M12.5 5.5l1.1-1.1"/><path d="M14 20h4.5a2.5 2.5 0 0 0 0-5h-.3A4 4 0 0 0 10.5 13a3.5 3.5 0 0 0-.5 6.97H14Z"/></svg>'
        : '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4.5a4.8 4.8 0 1 0 5.2 6.2A3.8 3.8 0 0 1 12 4.5Z"/><path d="M14 20h4.5a2.5 2.5 0 0 0 0-5h-.3A4 4 0 0 0 10.5 13a3.5 3.5 0 0 0-.5 6.97H14Z"/></svg>',
      'partly-cloudy': day
        ? '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3.2"/><path d="M9 2.5V4M3.5 9H2M15 9h-1"/><path d="M4.8 4.8l1 1M12.2 4.8l-1 1"/><path d="M14 20h4.5a2.5 2.5 0 0 0 0-5h-.3A4 4 0 0 0 10.5 13a3.5 3.5 0 0 0-.5 6.97H14Z"/></svg>'
        : '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 4.2A4.5 4.5 0 1 0 16.8 10a3.6 3.6 0 0 1-5.3-5.8Z"/><path d="M14 20h4.5a2.5 2.5 0 0 0 0-5h-.3A4 4 0 0 0 10.5 13a3.5 3.5 0 0 0-.5 6.97H14Z"/></svg>',
      cloudy: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 0-8h-.5A5.5 5.5 0 0 0 6 8.5 4.5 4.5 0 0 0 7 18Z"/></svg>',
      fog: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14M3 12h18M5 16h14"/></svg>',
      drizzle: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15h9a3.5 3.5 0 0 0 0-7h-.4A4.5 4.5 0 0 0 6.8 7 3.8 3.8 0 0 0 7 15Z"/><path d="M8 18v1M12 18v2M16 18v1"/></svg>',
      rain: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14h9a3.5 3.5 0 0 0 0-7h-.4A4.5 4.5 0 0 0 6.8 6 3.8 3.8 0 0 0 7 14Z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/></svg>',
      snow: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14h9a3.5 3.5 0 0 0 0-7h-.4A4.5 4.5 0 0 0 6.8 6 3.8 3.8 0 0 0 7 14Z"/><path d="M8 18h.01M12 18h.01M16 18h.01M10 21h.01M14 21h.01"/></svg>',
      storm: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14h9a3.5 3.5 0 0 0 0-7h-.4A4.5 4.5 0 0 0 6.8 6 3.8 3.8 0 0 0 7 14Z"/><path d="m13 13-2 4h3l-2 4"/></svg>'
    };
    return icons[kind] || icons.cloudy;
  }

  function setWeatherLoading() {
    $('weatherTemp').textContent = '--°';
    $('weatherDesc').textContent = 'Cargando clima...';
    $('weatherExtra').textContent = '';
    $('weatherLocationText').textContent = locationLabel(weatherLocation);
  }

  function locationLabel(loc) {
    if (!loc) return 'Configurar ubicación';
    const parts = [loc.name, loc.admin1, loc.country].filter(Boolean);
    // avoid duplicate name/admin1
    const unique = parts.filter((v, i) => parts.indexOf(v) === i);
    return unique.slice(0, 2).join(', ');
  }

  async function fetchWeather() {
    if (!weatherLocation) return;
    setWeatherLoading();
    const { latitude, longitude, timezone } = weatherLocation;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=${encodeURIComponent(timezone || 'auto')}&forecast_days=1`;

    try {
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      renderWeather(data);
    } catch (err) {
      console.warn('[Clima] Error:', err);
      $('weatherTemp').textContent = '--°';
      $('weatherDesc').textContent = 'No se pudo cargar el clima';
      $('weatherExtra').textContent = 'Toca para reintentar o cambiar ubicación.';
      $('weatherLocationText').textContent = locationLabel(weatherLocation);
      $('weatherIcon').innerHTML = weatherIconSVG('cloudy');
    }
  }

  function renderWeather(data) {
    const current = data.current || {};
    const daily = data.daily || {};
    const temp = Math.round(current.temperature_2m);
    const feels = Math.round(current.apparent_temperature);
    const humidity = current.relative_humidity_2m;
    const code = current.weather_code;
    const isDay = (current.is_day === 0) ? false : (current.is_day === 1 ? true : (new Date().getHours() >= 6 && new Date().getHours() < 19));
    const [desc, kind] = weatherCodeInfo(code);
    const max = daily.temperature_2m_max ? Math.round(daily.temperature_2m_max[0]) : null;
    const min = daily.temperature_2m_min ? Math.round(daily.temperature_2m_min[0]) : null;

    $('weatherTemp').textContent = (Number.isFinite(temp) ? temp : '--') + '°C';
    $('weatherDesc').textContent = desc + (isDay ? '' : ' · Noche');
    $('weatherIcon').innerHTML = weatherIconSVG(kind, isDay);
    $('weatherIcon').style.color = isDay ? '#C89A5B' : '#7E8FA8';
    $('weatherIcon').style.background = isDay ? '#FBF6EE' : '#F1F4F8';
    $('weatherLocationText').textContent = locationLabel(weatherLocation);

    const parts = [];
    if (Number.isFinite(feels)) parts.push(`Sensación ${feels}°`);
    if (max !== null && min !== null) parts.push(`Máx ${max}° / Mín ${min}°`);
    if (typeof humidity === 'number') parts.push(`Humedad ${humidity}%`);
    $('weatherExtra').textContent = parts.join(' · ');
  }

  function bindWeather() {
    const panel = $('locationPanel');
    const openBtn = $('weatherMainBtn');
    const closeBtn = $('closeLocationBtn');
    const form = $('locationForm');
    const input = $('locationSearchInput');
    const results = $('locationResults');

    openBtn.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) {
        input.focus();
        if (input.value.trim()) searchLocations(input.value.trim());
      }
    });
    closeBtn.addEventListener('click', () => { panel.hidden = true; });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      await searchLocations(q);
    });

    async function searchLocations(query) {
      results.innerHTML = '<p class="location-empty">Buscando...</p>';
      try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=es&format=json`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        const list = Array.isArray(data.results) ? data.results : [];
        if (list.length === 0) {
          results.innerHTML = '<p class="location-empty">No se encontraron ciudades. Prueba con otro nombre.</p>';
          return;
        }
        results.innerHTML = list.map(loc => {
          const name = escapeHTML(loc.name || '');
          const detail = escapeHTML([loc.admin1, loc.country].filter(Boolean).join(', '));
          const payload = encodeURIComponent(JSON.stringify({
            name: loc.name || '',
            admin1: loc.admin1 || '',
            country: loc.country || '',
            latitude: loc.latitude,
            longitude: loc.longitude,
            timezone: loc.timezone || 'auto'
          }));
          return `
            <button type="button" class="location-result" data-loc="${payload}">
              <div>
                <p class="location-result-name">${name}</p>
                <p class="location-result-detail">${detail || 'Ubicación'}</p>
              </div>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
            </button>`;
        }).join('');

        results.querySelectorAll('[data-loc]').forEach(btn => {
          btn.addEventListener('click', () => {
            try {
              const loc = JSON.parse(decodeURIComponent(btn.getAttribute('data-loc')));
              weatherLocation = loc;
              saveJSON(STORAGE.weather, weatherLocation);
              panel.hidden = true;
              results.innerHTML = '';
              input.value = '';
              fetchWeather();
            } catch (_) { /* ignore */ }
          });
        });
      } catch (err) {
        console.warn('[Clima] Geocoding error:', err);
        results.innerHTML = '<p class="location-empty">No se pudo buscar la ciudad. Revisa tu conexión.</p>';
      }
    }
  }
  // --------------------------------------------------
  // Noticias
  // --------------------------------------------------
  const NEWS_SOURCES = [
    { id: 'un-es', name: 'ONU Noticias', shortName: 'ONU', country: 'Internacional', type: 'Oficial', url: 'https://news.un.org/es/', feed: 'https://news.un.org/feed/subscribe/es/news/all/rss.xml', note: 'Organización de las Naciones Unidas (fuente oficial).' },
    { id: 'bbc-mundo', name: 'BBC Mundo', shortName: 'BBC Mundo', country: 'Reino Unido', type: 'Medio público', url: 'https://www.bbc.com/mundo', feed: 'https://feeds.bbci.co.uk/mundo/rss.xml', note: 'Servicio público internacional de la BBC.' },
    { id: 'dw-es', name: 'DW Español', shortName: 'DW', country: 'Alemania', type: 'Medio público', url: 'https://www.dw.com/es/', feed: 'https://rss.dw.com/xml/rss-sp-all', note: 'Deutsche Welle, medio público internacional de Alemania.' },
    { id: 'granma', name: 'Granma', shortName: 'Granma', country: 'Cuba', type: 'Medio oficial', url: 'https://www.granma.cu/', feed: 'https://www.granma.cu/feed', note: 'Granma, órgano oficial del Partido Comunista de Cuba.' },
    { id: 'cubadebate', name: 'Cubadebate', shortName: 'Cubadebate', country: 'Cuba', type: 'Medio', url: 'http://www.cubadebate.cu/categoria/noticias/', feed: 'http://www.cubadebate.cu/categoria/noticias/feed/', note: 'Cubadebate, sección de noticias.' },
    { id: 'bbc-world', name: 'BBC World', shortName: 'BBC World', country: 'UK', type: 'Public media', url: 'https://www.bbc.com/news/world', feed: 'https://feeds.bbci.co.uk/news/world/rss.xml', note: 'BBC international public news service (English).' },
    { id: 'nyt-world', name: 'NYT World', shortName: 'NYT', country: 'EE. UU.', type: 'Medio de referencia', url: 'https://www.nytimes.com/section/world', feed: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', note: 'The New York Times, sección internacional (English).' }
  ];

  let currentSourceId = NEWS_SOURCES[0].id;
  let newsCache = {};

  function getSource(id) { return NEWS_SOURCES.find(s => s.id === id) || NEWS_SOURCES[0]; }

  function renderSourceBar() {
    const bar = $('sourceBar');
    bar.innerHTML = NEWS_SOURCES.map(s => {
      const active = s.id === currentSourceId;
      return `
        <button type="button" class="source-pill ${active ? 'active' : ''}" data-source="${escapeHTML(s.id)}" aria-pressed="${active ? 'true' : 'false'}" title="${escapeHTML(s.note)}">
          <span class="pill-dot" aria-hidden="true"></span>
          <span>${escapeHTML(s.shortName)}</span>
        </button>`;
    }).join('');

    bar.querySelectorAll('[data-source]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-source');
        if (id === currentSourceId) return;
        currentSourceId = id;
        renderSourceBar();
        loadNewsForCurrentSource();
      });
    });
  }

  function setNewsLoading(loading) {
    const status = $('newsStatus');
    const list = $('newsList');
    const err = $('newsError');
    const refreshBtn = $('refreshNewsBtn');
    const refreshIcon = refreshBtn.querySelector('svg');
    status.classList.toggle('show', loading);
    if (loading) { list.innerHTML = ''; err.hidden = true; }
    refreshBtn.disabled = loading;
    refreshIcon.classList.toggle('spin-icon', loading);
  }

  function showNewsError(source, message) {
    const err = $('newsError');
    $('newsErrorText').textContent = message || 'No se pudo cargar esta fuente en este momento. Puedes intentar de nuevo o abrir la fuente directamente.';
    const errLink = $('newsErrorLink');
    errLink.href = source.url;
    errLink.textContent = `Abrir ${source.name}`;
    err.hidden = false;
  }

  function updateNewsMeta(source, fetchedAt) {
    $('newsSourceLabel').textContent = `${source.name} · ${source.type}`;
    $('newsUpdated').textContent = fetchedAt ? `Actualizado ${relativeTime(fetchedAt)}` : '';
  }

  function pickImageFromItem(item) {
    const thumb = item.getElementsByTagNameNS('*', 'thumbnail')[0];
    if (thumb && thumb.getAttribute('url')) return thumb.getAttribute('url');
    const mediaContents = item.getElementsByTagNameNS('*', 'content');
    if (mediaContents && mediaContents.length > 0) {
      for (let i = 0; i < mediaContents.length; i++) {
        const url = mediaContents[i].getAttribute('url') || '';
        const medium = (mediaContents[i].getAttribute('medium') || '').toLowerCase();
        const type = (mediaContents[i].getAttribute('type') || '').toLowerCase();
        if (url && (medium === 'image' || type.startsWith('image') || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(url))) return url;
      }
      for (let i = 0; i < mediaContents.length; i++) {
        const url = mediaContents[i].getAttribute('url') || '';
        if (url && /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(url)) return url;
      }
    }
    const enclosure = item.querySelector('enclosure');
    if (enclosure) {
      const type = (enclosure.getAttribute('type') || '').toLowerCase();
      const url = enclosure.getAttribute('url');
      if (url && (!type || type.startsWith('image'))) return url;
    }
    const encoded = item.getElementsByTagNameNS('*', 'encoded')[0];
    const descNode = encoded || item.querySelector('description');
    if (descNode) {
      const html = descNode.textContent || '';
      const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (match && match[1]) return match[1];
    }
    return '';
  }

  function parseRSS(xmlText, source) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'text/xml');
    const parseError = doc.querySelector('parsererror');
    if (parseError) throw new Error('No se pudo leer el feed RSS.');
    let items = Array.from(doc.querySelectorAll('item'));
    let isAtom = false;
    if (items.length === 0) { items = Array.from(doc.getElementsByTagName('entry')); isAtom = true; }
    return items.slice(0, 10).map(item => {
      const get = (tag) => { const el = item.querySelector(tag); return el ? (el.textContent || '').trim() : ''; };
      let title = get('title');
      let link = '';
      if (isAtom) {
        const links = Array.from(item.getElementsByTagName('link'));
        const alt = links.find(l => (l.getAttribute('rel') || 'alternate') === 'alternate') || links[0];
        link = alt ? (alt.getAttribute('href') || '').trim() : '';
      } else {
        link = get('link');
        if (!link) { const linkEl = item.querySelector('link'); link = linkEl ? (linkEl.textContent || '').trim() : ''; }
        if (!link) { const guid = item.querySelector('guid'); if (guid && guid.getAttribute('isPermaLink') !== 'false') link = (guid.textContent || '').trim(); }
      }
      const pubDate = get('pubDate') || get('published') || get('updated') || get('dc\\:date');
      let description = get('description') || get('summary') || get('content');
      description = truncate(stripHTML(description), 170);
      const image = pickImageFromItem(item);
      return { title: stripHTML(title) || 'Sin título', link: safeURL(link), pubDate, description, image: image ? safeURL(image) : '', sourceName: source.name };
    }).filter(x => x.title && x.link && x.link !== '#');
  }

  async function fetchWithTimeout(url, ms) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetch(url, { signal: controller.signal, headers: { 'Accept': 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } finally { clearTimeout(timer); }
  }

  async function fetchFeed(source) {
    const feedUrl = source.feed;
    const attempts = [
      'https://api.allorigins.win/raw?url=' + encodeURIComponent(feedUrl),
      'https://corsproxy.io/?url=' + encodeURIComponent(feedUrl),
      'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(feedUrl),
      feedUrl
    ];
    let lastErr = null;
    for (const url of attempts) {
      try {
        const text = await fetchWithTimeout(url, 12000);
        if (!text || text.length < 40) throw new Error('Respuesta vacía');
        // Guard against proxy error pages
        if (text.includes('<!DOCTYPE html>') && !text.includes('<rss') && !text.includes('<feed') && !text.includes('<item') && !text.includes('<entry')) {
          throw new Error('Respuesta no válida');
        }
        const items = parseRSS(text, source);
        if (items.length === 0) throw new Error('No se encontraron titulares en el feed.');
        return items;
      } catch (err) { lastErr = err; }
    }
    throw lastErr || new Error('No se pudo cargar el feed.');
  }

  function renderNews(items, source) {
    const list = $('newsList');
    if (!items || items.length === 0) { list.innerHTML = ''; showNewsError(source, 'Esta fuente no devolvió titulares en este momento.'); return; }
    list.innerHTML = items.map(item => {
      const title = escapeHTML(item.title);
      const desc = escapeHTML(item.description || '');
      const link = escapeHTML(item.link);
      const time = item.pubDate ? relativeTime(item.pubDate) : '';
      const sourceName = escapeHTML(item.sourceName);
      const img = item.image ? escapeHTML(item.image) : '';
      const fallbackIcon = window.__newsFallbackIcon();
      const thumb = img
        ? `<img src="${img}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"><div class="news-thumb-fallback" style="display:none">${fallbackIcon}</div>`
        : `<div class="news-thumb-fallback">${fallbackIcon}</div>`;
      return `
        <a class="news-card" href="${link}" target="_blank" rel="noopener noreferrer">
          <div class="news-thumb" aria-hidden="true">${thumb}</div>
          <div class="news-card-body">
            <div class="news-card-meta">
              <span class="news-card-source">${sourceName}</span>
              ${time ? `<span class="sep" aria-hidden="true">·</span><span class="news-card-time">${escapeHTML(time)}</span>` : ''}
            </div>
            <h3 class="news-card-title">${title}</h3>
            ${desc ? `<p class="news-card-desc">${desc}</p>` : ''}
          </div>
        </a>`;
    }).join('');
  }

  window.__newsFallbackIcon = function () {
    return '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Z"/><path d="M4 22a2 2 0 0 1-2-2V9h4"/><path d="M10 6h8M10 10h8M10 14h5"/></svg>';
  };

  async function loadNewsForCurrentSource(force) {
    const source = getSource(currentSourceId);
    const cached = newsCache[source.id];
    const maxAge = 5 * 60 * 1000;
    updateNewsMeta(source, cached ? cached.fetchedAt : null);
    if (!force && cached && (Date.now() - cached.fetchedAt < maxAge)) { $('newsError').hidden = true; renderNews(cached.items, source); return; }
    setNewsLoading(true);
    try {
      const items = await fetchFeed(source);
      newsCache[source.id] = { items, fetchedAt: Date.now() };
      setNewsLoading(false);
      $('newsError').hidden = true;
      updateNewsMeta(source, newsCache[source.id].fetchedAt);
      renderNews(items, source);
    } catch (err) {
      setNewsLoading(false);
      $('newsList').innerHTML = '';
      const msg = (err && err.name === 'AbortError')
        ? 'La fuente tardó demasiado en responder. Intenta de nuevo o abre la fuente directamente.'
        : 'No se pudo cargar esta fuente en este momento. Puede ser un bloqueo de red o del navegador. Intenta de nuevo o abre la fuente directamente.';
      showNewsError(source, msg);
      console.warn('[Noticias] Error cargando feed:', source.name, err);
    }
  }

  function bindNews() {
    $('refreshNewsBtn').addEventListener('click', () => loadNewsForCurrentSource(true));
  }

  // --------------------------------------------------
  // Chat
  // --------------------------------------------------
  let chatMessages = [];
  let chatRef = null;

  function normalizeChat(list) {
    const arr = Array.isArray(list) ? list : (list && typeof list === 'object' ? Object.values(list) : []);
    return arr.filter(m => m && typeof m.id === 'string' && typeof m.text === 'string').map(m => ({
      id: m.id,
      text: String(m.text).slice(0, 300),
      personId: ensurePersonExists(m.personId || ''),
      createdAt: m.createdAt || Date.now()
    })).sort((a,b) => (a.createdAt||0) - (b.createdAt||0)).slice(-100);
  }

  function loadChat() {
    chatMessages = normalizeChat(loadJSON(STORAGE.chat, []));
  }
  function saveChat() {
    saveJSON(STORAGE.chat, chatMessages);
    if (syncEnabled && chatRef) {
      chatRef.set(chatMessages).catch((err) => console.warn('[Sync] chat save error:', err));
    }
  }

  function bindChatSync() {
    if (!syncEnabled || !db) return;
    chatRef = db.ref('panel/chat');
    chatRef.on('value', (snap) => {
      const val = snap.val();
      chatMessages = normalizeChat(val);
      saveJSON(STORAGE.chat, chatMessages);
      renderChat();
    });
  }

  function renderChat() {
    const list = $('chatMessages');
    const empty = $('chatEmpty');
    const personSelect = $('chatPerson');
    if (!list || !empty) return;

    if (personSelect) {
      const current = personSelect.value;
      personSelect.innerHTML = people.map(p => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.name)}</option>`).join('');
      if (current && people.some(p => p.id === current)) personSelect.value = current;
      else if (selectedPersonId !== 'all' && people.some(p => p.id === selectedPersonId)) personSelect.value = selectedPersonId;
    }

    if (chatMessages.length === 0) {
      list.innerHTML = '';
      empty.classList.add('show');
      return;
    }
    empty.classList.remove('show');
    const sorted = chatMessages.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    list.innerHTML = sorted.map(msg => {
      const pName = personName(msg.personId);
      const pColor = personColor(msg.personId);
      const time = formatDateTime(new Date(msg.createdAt || Date.now()));
      return `
        <div class="chat-msg">
          <div class="chat-msg-head">
            <span class="chat-author"><span class="person-dot" style="background:${escapeHTML(pColor)}"></span>${escapeHTML(pName)}</span>
            <span class="chat-time">${escapeHTML(time)}</span>
          </div>
          <p class="chat-text">${escapeHTML(msg.text)}</p>
        </div>`;
    }).join('');
    list.scrollTop = list.scrollHeight;
  }

  function bindChat() {
    const form = $('chatForm');
    const input = $('chatInput');
    const personSelect = $('chatPerson');
    const clearBtn = $('clearChatBtn');
    if (!form) return;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      chatMessages.push({
        id: uid(),
        text: text.slice(0, 300),
        personId: ensurePersonExists(personSelect.value),
        createdAt: Date.now()
      });
      // keep last 100 messages
      if (chatMessages.length > 100) chatMessages = chatMessages.slice(-100);
      saveChat();
      renderChat();
      input.value = '';
      input.focus();
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (chatMessages.length === 0) return;
        const ok = confirm('¿Borrar todos los mensajes del chat en este dispositivo?');
        if (!ok) return;
        chatMessages = [];
        saveChat();
        renderChat();
      });
    }
  }

  // --------------------------------------------------
  // Nieve (efecto navideño)
  // --------------------------------------------------
  function initSnow() {
    const layer = $('snowLayer');
    if (!layer) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    const flakes = 48;
    const chars = ['❄', '❅', '❆', '✻', '✼'];
    const frag = document.createDocumentFragment();

    for (let i = 0; i < flakes; i++) {
      const el = document.createElement('span');
      el.className = 'snowflake';
      el.textContent = chars[Math.floor(Math.random() * chars.length)];
      const size = 10 + Math.random() * 18;
      const left = Math.random() * 100;
      const fallDuration = 9 + Math.random() * 14;
      const swayDuration = 3 + Math.random() * 4;
      const delay = Math.random() * 14;
      const opacity = 0.45 + Math.random() * 0.5;

      el.style.left = left + 'vw';
      el.style.fontSize = size.toFixed(1) + 'px';
      el.style.opacity = opacity.toFixed(2);
      el.style.animationDuration = fallDuration.toFixed(2) + 's, ' + swayDuration.toFixed(2) + 's';
      el.style.animationDelay = (-delay).toFixed(2) + 's, ' + (Math.random() * 2).toFixed(2) + 's';
      frag.appendChild(el);
    }

    layer.innerHTML = '';
    layer.appendChild(frag);
  }

  // --------------------------------------------------
  // Auth (Firebase Authentication)
  // --------------------------------------------------
  let currentUser = null;
  let dashboardStarted = false;

  function showAuth() {
    $('authScreen').hidden = false;
    $('appShell').hidden = true;
  }
  function showApp() {
    $('authScreen').hidden = true;
    $('appShell').hidden = false;
  }

  function setAuthError(id, msg) {
    const el = $(id);
    if (el) el.textContent = msg || '';
  }

  function friendlyAuthError(err) {
    const code = err && err.code ? err.code : '';
    const map = {
      'auth/invalid-email': 'El correo no es válido.',
      'auth/missing-password': 'Escribe la contraseña.',
      'auth/invalid-credential': 'Correo o contraseña incorrectos.',
      'auth/user-not-found': 'No existe una cuenta con ese correo.',
      'auth/wrong-password': 'Contraseña incorrecta.',
      'auth/email-already-in-use': 'Ese correo ya tiene una cuenta.',
      'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
      'auth/network-request-failed': 'Error de red. Revisa tu conexión.',
      'auth/too-many-requests': 'Demasiados intentos. Espera un momento y vuelve a intentar.'
    };
    return map[code] || 'No se pudo completar la acción. Intenta de nuevo.';
  }

  function updateUserChip() {
    const name = (currentUser && (currentUser.displayName || currentUser.email)) || 'Usuario';
    const el = $('userChipName');
    if (el) el.textContent = name;
  }

  async function handleSignup(e) {
    e.preventDefault();
    setAuthError('signupError', '');
    if (!syncEnabled || !firebase.auth) {
      setAuthError('signupError', 'Falta configurar Firebase para usar cuentas.');
      return;
    }
    const name = $('signupName').value.trim();
    const email = $('signupEmail').value.trim();
    const password = $('signupPassword').value;
    try {
      const cred = await firebase.auth().createUserWithEmailAndPassword(email, password);
      if (cred.user && name) {
        await cred.user.updateProfile({ displayName: name });
      }
      $('signupForm').reset();
    } catch (err) {
      console.warn('[Auth] signup error:', err);
      setAuthError('signupError', friendlyAuthError(err));
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('loginError', '');
    if (!syncEnabled || !firebase.auth) {
      setAuthError('loginError', 'Falta configurar Firebase para usar cuentas.');
      return;
    }
    const email = $('loginEmail').value.trim();
    const password = $('loginPassword').value;
    try {
      await firebase.auth().signInWithEmailAndPassword(email, password);
      $('loginForm').reset();
    } catch (err) {
      console.warn('[Auth] login error:', err);
      setAuthError('loginError', friendlyAuthError(err));
    }
  }

  async function handleLogout() {
    try {
      if (firebase.auth) await firebase.auth().signOut();
    } catch (err) {
      console.warn('[Auth] logout error:', err);
    }
  }

  function bindAuthUI() {
    const tabLogin = $('authTabLogin');
    const tabSignup = $('authTabSignup');
    const loginForm = $('loginForm');
    const signupForm = $('signupForm');

    function showTab(tab) {
      const isLogin = tab === 'login';
      tabLogin.classList.toggle('active', isLogin);
      tabSignup.classList.toggle('active', !isLogin);
      loginForm.hidden = !isLogin;
      signupForm.hidden = isLogin;
      setAuthError('loginError', '');
      setAuthError('signupError', '');
    }

    tabLogin.addEventListener('click', () => showTab('login'));
    tabSignup.addEventListener('click', () => showTab('signup'));
    loginForm.addEventListener('submit', handleLogin);
    signupForm.addEventListener('submit', handleSignup);
    $('logoutBtn').addEventListener('click', handleLogout);
  }

  function startDashboardOnce() {
    if (dashboardStarted) return;
    dashboardStarted = true;
    startClock();
    loadPeople();
    loadFilter();
    loadEvents();
    loadShopping();
    loadNotes();
    loadNotified();
    loadWeatherLocation();
    loadChat();

    bindModal();
    bindAgenda();
    bindShopping();
    bindNotes();
    bindReminders();
    bindWeather();
    bindNews();
    bindChat();

    // Renderizar/actualizar datos
    renderPeople();
    renderAgenda();
    renderShopping();
    renderNotes();
    renderReminders();
    renderChat();
    setSyncStatus();
    bindShoppingSync();
    bindChatSync();

    renderSourceBar();
    loadNewsForCurrentSource();
    fetchWeather();

    checkReminders();
    notificationCheckTimer = setInterval(() => {
      checkReminders();
      renderReminders();
      const source = getSource(currentSourceId);
      const cached = newsCache[source.id];
      if (cached) updateNewsMeta(source, cached.fetchedAt);
    }, 30000);

    setInterval(fetchWeather, 30 * 60 * 1000);
  }

  // --------------------------------------------------
  // Init
  // --------------------------------------------------
  function init() {
    initSnow();
    initSync();
    bindAuthUI();

    // Si Firebase Auth no está disponible, permitir uso local
    if (!syncEnabled || !window.firebase || !firebase.auth) {
      showApp();
      startDashboardOnce();
      const chip = document.getElementById('userChip');
      if (chip) chip.style.display = 'none';
      return;
    }

    firebase.auth().onAuthStateChanged((user) => {
      currentUser = user;
      if (user) {
        updateUserChip();
        showApp();
        startDashboardOnce();
      } else {
        showAuth();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
