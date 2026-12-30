(function (global) {
  'use strict';

  const EJ = global.EstanteJogos;
  const Catalog = EJ.Catalog;
  const Storage = EJ.Storage;
  const AudioFX = EJ.AudioFX;
  const ShelfRender = EJ.ShelfRender;
  const Roulette = EJ.Roulette;
  const Advisor = EJ.Advisor;
  const Modal = EJ.Modal;

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  let state = Storage.loadState();
  let activeView = 'shelf';
  let sortState = { key: 'title', dir: 'asc' };
  let toastTimer = 0;

  function showToast(msg, isError) {
    const box = $('toast');
    if (!box) return;
    box.textContent = msg;
    box.hidden = false;
    box.className = 'toast' + (isError ? ' is-error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      box.hidden = true;
    }, 3200);
  }

  function persist() {
    Storage.saveState(state);
  }

  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    state.settings.theme = next;
    document.documentElement.setAttribute('data-theme', next);
    $('btn-theme').textContent = next === 'dark' ? 'Pergaminho' : 'Nogueira';
  }

  function getFilteredGames() {
    const query = ($('search-input').value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const store = $('filter-store').value;
    const status = $('filter-status').value;
    const linux = $('filter-linux').value;
    const onlyQueue = $('chk-queue').checked;

    return state.games.filter(function (g) {
      if (store !== 'all' && g.store !== store) return false;
      if (status !== 'all' && g.status !== status) return false;
      if (linux === 'native' && g.linux !== 'native') return false;
      if (linux === 'platinum' && g.linux !== 'native' && g.linux !== 'platinum') return false;
      if (onlyQueue && !g.queue) return false;
      if (query) {
        const hay = (g.title + ' ' + (g.subtitle || '') + ' ' + (g.saga || '') + ' ' + (g.notes || ''))
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (hay.indexOf(query) === -1) return false;
      }
      return true;
    });
  }

  function updateInspector(game) {
    const bar = $('spine-inspector');
    if (!bar) return;
    if (!game) {
      bar.textContent = 'Passe o cursor sobre uma lombada para inspecionar detalhes ou clique para abrir o Manual do Jogador.';
      return;
    }
    const storeLabel = (Catalog.STORES[game.store] || { label: game.store }).label;
    const statusLabel = (Catalog.STATUSES[game.status] || { label: game.status }).label;
    const linuxLabel = (Catalog.LINUX_TIERS[game.linux] || { label: game.linux }).label;
    bar.replaceChildren();
    bar.appendChild(el('strong', 'insp-title', game.title));
    bar.appendChild(el('span', 'insp-meta', storeLabel + ' · ' + statusLabel + ' · ' + game.hours + 'h · ' + linuxLabel + (game.saga ? ' · Saga ' + game.saga : '')));
  }

  function updateStats() {
    const total = state.games.length;
    const playing = state.games.filter(function (g) { return g.status === 'playing'; }).length;
    const completed = state.games.filter(function (g) { return g.status === 'completed'; }).length;
    const queueCount = state.games.filter(function (g) { return g.queue; }).length;
    const backlogHours = state.games
      .filter(function (g) { return g.status === 'backlog' || g.status === 'paused' || g.status === 'playing'; })
      .reduce(function (sum, g) { return sum + (Number(g.hours) || 0); }, 0);

    $('stat-total').textContent = String(total);
    $('stat-playing').textContent = String(playing);
    $('stat-completed').textContent = String(completed);
    $('stat-hours').textContent = backlogHours + 'h';
    $('stat-queue').textContent = String(queueCount);
  }

  let booklet;
  let rouletteCtrl;
  let advisorCtrl;

  function makeCallbacks() {
    return {
      onInspect: updateInspector,
      onOpen: function (game) {
        booklet.open(game, getFilteredGames());
      },
      onSort: function (key) {
        if (sortState.key === key) {
          sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
        } else {
          sortState = { key, dir: key === 'hours' || key === 'rating' ? 'desc' : 'asc' };
        }
        renderCurrentView();
      },
      onNewShelf: function () {
        $('input-shelf-name').value = '';
        $('input-shelf-desc').value = '';
        $('dialog-shelf').showModal();
      },
      onDeleteShelf: function (shelfId) {
        if (!global.confirm('Remover esta estante exclusiva? Os jogos continuam na biblioteca.')) return;
        state.shelves = state.shelves.filter(function (s) { return s.id !== shelfId; });
        for (let i = 0; i < state.games.length; i++) {
          state.games[i].shelves = (state.games[i].shelves || []).filter(function (id) { return id !== shelfId; });
        }
        persist();
        renderCurrentView();
        showToast('Estante removida.');
      },
      onNewWish: function () {
        $('input-wish-title').value = '';
        $('input-wish-window').value = '';
        $('input-wish-saga').value = '';
        $('input-wish-notes').value = '';
        $('dialog-wish').showModal();
      },
      onPromoteWish: function (w) {
        const promoted = Storage.sanitizeGame({
          id: 'game-' + Date.now().toString(36),
          title: w.title,
          store: w.store,
          category: w.category,
          status: 'backlog',
          hours: 15,
          year: new Date().getFullYear(),
          saga: w.saga || '',
          linux: 'platinum',
          moods: ['imersao'],
          queue: true,
          tone: state.games.length % 10,
          notes: w.notes || ''
        }, state.games.length);
        if (promoted) {
          state.games.unshift(promoted);
          state.wishlist = state.wishlist.filter(function (x) { return x.id !== w.id; });
          persist();
          renderAll();
          showToast(w.title + ' movido para a estante.');
        }
      },
      onDeleteWish: function (wishId) {
        state.wishlist = state.wishlist.filter(function (w) { return w.id !== wishId; });
        persist();
        renderCurrentView();
        showToast('Item removido da lista de desejos.');
      }
    };
  }

  function renderCurrentView() {
    const filtered = getFilteredGames();
    const cbs = makeCallbacks();
    const host = $('view-container');
    $('spine-inspector').hidden = activeView !== 'shelf' && activeView !== 'custom';

    if (activeView === 'shelf') {
      ShelfRender.renderPhysicalShelves(host, filtered, cbs);
    } else if (activeView === 'custom') {
      ShelfRender.renderCustomShelves(host, state, filtered, cbs);
    } else if (activeView === 'wishlist') {
      ShelfRender.renderWishlist(host, state.wishlist, cbs);
    } else if (activeView === 'sagas') {
      ShelfRender.renderSagas(host, state.games, state.wishlist, cbs);
    } else if (activeView === 'list') {
      ShelfRender.renderTableView(host, filtered, sortState, cbs);
    }
  }

  function renderAll() {
    updateStats();
    renderCurrentView();
    if (rouletteCtrl) rouletteCtrl.refresh();
  }

  function setView(viewName) {
    activeView = viewName;
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    renderCurrentView();
  }

  function downloadFile(content, mime, filename) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 800);
  }

  function fillCategorySelect(selectEl, includeAll) {
    selectEl.replaceChildren();
    if (includeAll) {
      const all = el('option', '', 'Todos os ritmos');
      all.value = 'all';
      selectEl.appendChild(all);
    }
    for (let i = 0; i < Catalog.CATEGORIES.length; i++) {
      const c = Catalog.CATEGORIES[i];
      const opt = el('option', '', c.label);
      opt.value = c.id;
      selectEl.appendChild(opt);
    }
  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setView(btn.dataset.view);
      });
    });

    ['search-input', 'filter-store', 'filter-status', 'filter-linux', 'chk-queue'].forEach(function (id) {
      const node = $(id);
      node.addEventListener(id === 'search-input' ? 'input' : 'change', renderCurrentView);
    });

    $('btn-clear-filters').addEventListener('click', function () {
      $('search-input').value = '';
      $('filter-store').value = 'all';
      $('filter-status').value = 'all';
      $('filter-linux').value = 'all';
      $('chk-queue').checked = false;
      renderCurrentView();
    });

    $('btn-theme').addEventListener('click', function () {
      applyTheme(state.settings.theme === 'dark' ? 'light' : 'dark');
      persist();
    });

    $('btn-sound').addEventListener('click', function () {
      state.settings.sound = !state.settings.sound;
      AudioFX.setEnabled(state.settings.sound);
      $('btn-sound').textContent = state.settings.sound ? 'Som: ligado' : 'Som: mudo';
      persist();
    });

    $('chk-ext-covers').checked = Boolean(state.settings.externalCovers);
    $('chk-ext-covers').addEventListener('change', function () {
      state.settings.externalCovers = $('chk-ext-covers').checked;
      persist();
      renderCurrentView();
    });

    $('btn-add-game').addEventListener('click', function () {
      $('form-add-game').reset();
      $('add-year').value = String(new Date().getFullYear());
      $('add-hours').value = '12';
      $('dialog-add-game').showModal();
    });

    $('cancel-add-game').addEventListener('click', function () {
      $('dialog-add-game').close();
    });

    $('form-add-game').addEventListener('submit', function (ev) {
      ev.preventDefault();
      const created = Storage.sanitizeGame({
        id: 'game-' + Date.now().toString(36),
        title: $('add-title').value,
        subtitle: $('add-subtitle').value,
        store: $('add-store').value,
        category: $('add-category').value,
        status: $('add-status').value,
        hours: Number($('add-hours').value) || 0,
        year: Number($('add-year').value) || new Date().getFullYear(),
        saga: $('add-saga').value,
        linux: $('add-linux').value,
        steamAppId: $('add-appid').value,
        tone: state.games.length % 10,
        notes: $('add-notes').value
      }, state.games.length);
      if (created) {
        state.games.unshift(created);
        persist();
        renderAll();
        $('dialog-add-game').close();
        showToast(created.title + ' adicionado à estante.');
      }
    });

    $('cancel-shelf').addEventListener('click', function () { $('dialog-shelf').close(); });
    $('form-shelf').addEventListener('submit', function (ev) {
      ev.preventDefault();
      const sh = Storage.sanitizeShelf({
        id: 'shelf-' + Date.now().toString(36),
        name: $('input-shelf-name').value,
        description: $('input-shelf-desc').value
      }, state.shelves.length);
      if (sh) {
        state.shelves.push(sh);
        persist();
        renderCurrentView();
        $('dialog-shelf').close();
        showToast('Estante "' + sh.name + '" criada.');
      }
    });

    $('cancel-wish').addEventListener('click', function () { $('dialog-wish').close(); });
    $('form-wish').addEventListener('submit', function (ev) {
      ev.preventDefault();
      const wi = Storage.sanitizeWishlistItem({
        id: 'wish-' + Date.now().toString(36),
        title: $('input-wish-title').value,
        store: $('input-wish-store').value,
        category: $('input-wish-category').value,
        window: $('input-wish-window').value,
        saga: $('input-wish-saga').value,
        notes: $('input-wish-notes').value
      }, state.wishlist.length);
      if (wi) {
        state.wishlist.unshift(wi);
        persist();
        renderCurrentView();
        $('dialog-wish').close();
        showToast(wi.title + ' adicionado aos desejos.');
      }
    });

    $('btn-open-roulette').addEventListener('click', function () {
      rouletteCtrl.refresh();
      $('dialog-roulette').showModal();
    });
    $('close-roulette').addEventListener('click', function () { $('dialog-roulette').close(); });

    $('btn-open-advisor').addEventListener('click', function () {
      advisorCtrl.refresh();
      $('dialog-advisor').showModal();
    });
    $('close-advisor').addEventListener('click', function () { $('dialog-advisor').close(); });

    $('btn-open-data').addEventListener('click', function () {
      $('dialog-data').showModal();
    });
    $('close-data').addEventListener('click', function () { $('dialog-data').close(); });

    $('btn-export-json').addEventListener('click', function () {
      downloadFile(Storage.exportJSON(state), 'application/json', 'estante-jogos-backup.json');
      showToast('Backup JSON exportado.');
    });

    $('btn-export-csv').addEventListener('click', function () {
      downloadFile(Storage.exportCSV(state), 'text/csv;charset=utf-8', 'estante-jogos.csv');
      showToast('Planilha CSV exportada.');
    });

    $('btn-import-json').addEventListener('click', function () {
      $('file-import-json').value = '';
      $('file-import-json').click();
    });

    $('file-import-json').addEventListener('change', function () {
      const f = $('file-import-json').files && $('file-import-json').files[0];
      if (!f) return;
      if (f.size > Storage.MAX_IMPORT_BYTES) {
        showToast('Arquivo acima de 512 KB.', true);
        return;
      }
      const reader = new FileReader();
      reader.onload = function () {
        const res = Storage.importJSON(String(reader.result || ''));
        if (!res.ok) {
          showToast(res.error, true);
          return;
        }
        state = res.state;
        applyTheme(state.settings.theme);
        persist();
        renderAll();
        $('dialog-data').close();
        showToast('Biblioteca importada com sucesso.');
      };
      reader.readAsText(f);
    });

    $('btn-start-fresh').addEventListener('click', function () {
      if (!global.confirm('Começar do zero apagará os jogos demonstrativos atuais do navegador. Continuar?')) return;
      const keepTheme = state.settings.theme;
      state = Catalog.createEmptySnapshot();
      state.settings.theme = keepTheme;
      persist();
      renderAll();
      $('dialog-data').close();
      showToast('Estante limpa. Pronto para montar sua biblioteca.');
    });

    $('btn-restore-demo').addEventListener('click', function () {
      if (!global.confirm('Restaurar o catálogo demonstrativo substituirá os dados atuais. Continuar?')) return;
      const keepTheme = state.settings.theme;
      state = Catalog.createDemoSnapshot();
      state.settings.theme = keepTheme;
      persist();
      renderAll();
      $('dialog-data').close();
      showToast('Catálogo demonstrativo restaurado.');
    });

    document.addEventListener('keydown', function (ev) {
      const tag = ev.target && ev.target.tagName;
      if (booklet && booklet.isOpen()) {
        if (ev.key === 'ArrowLeft' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
          ev.preventDefault();
          booklet.step(-1);
        } else if (ev.key === 'ArrowRight' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
          ev.preventDefault();
          booklet.step(1);
        }
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ev.key === '/') {
        ev.preventDefault();
        $('search-input').focus();
      } else if (ev.key === 'r' || ev.key === 'R') {
        ev.preventDefault();
        $('btn-open-roulette').click();
      }
    });
  }

  function boot() {
    fillCategorySelect($('add-category'), false);
    fillCategorySelect($('input-wish-category'), false);
    fillCategorySelect($('booklet-category'), false);
    fillCategorySelect($('roulette-cat'), true);

    applyTheme(state.settings.theme);
    AudioFX.setEnabled(state.settings.sound);
    $('btn-sound').textContent = state.settings.sound ? 'Som: ligado' : 'Som: mudo';

    booklet = Modal.initBookletModal(
      {
        dialog: $('dialog-booklet'),
        cover: $('booklet-cover'),
        title: $('booklet-title'),
        subtitle: $('booklet-subtitle'),
        storeChip: $('booklet-store'),
        yearChip: $('booklet-year'),
        linuxChip: $('booklet-linux'),
        sagaInput: $('booklet-saga'),
        hoursInput: $('booklet-hours'),
        statusSelect: $('booklet-status'),
        categorySelect: $('booklet-category'),
        queueCheck: $('booklet-queue'),
        notesInput: $('booklet-notes'),
        ratingBox: $('booklet-rating'),
        shelvesBox: $('booklet-shelves'),
        deleteBtn: $('booklet-delete'),
        prevBtn: $('booklet-prev'),
        nextBtn: $('booklet-next'),
        navIndex: $('booklet-index'),
        closeBtn: $('close-booklet'),
        confettiCanvas: $('confetti-canvas')
      },
      function () { return state; },
      {
        onUpdateGame: function (gameId, patch) {
          const target = state.games.find(function (g) { return g.id === gameId; });
          if (!target) return;
          Object.assign(target, patch);
          persist();
          renderAll();
        },
        onDeleteGame: function (gameId) {
          state.games = state.games.filter(function (g) { return g.id !== gameId; });
          persist();
          renderAll();
          showToast('Jogo removido da estante.');
        }
      }
    );

    rouletteCtrl = Roulette.initRouletteController(
      {
        cat: $('roulette-cat'),
        store: $('roulette-store'),
        status: $('roulette-status'),
        linux: $('roulette-linux'),
        maxHours: $('roulette-max-hours'),
        onlyQueue: $('roulette-queue'),
        poolCount: $('roulette-count'),
        spinBtn: $('btn-spin'),
        stage: $('roulette-stage'),
        winnerActions: $('roulette-winner-actions'),
        openBtn: $('roulette-open'),
        playBtn: $('roulette-play')
      },
      function () { return state; },
      {
        onClose: function () { $('dialog-roulette').close(); },
        onOpenGame: function (g) { booklet.open(g, getFilteredGames()); },
        onStartPlaying: function (gameId) {
          const g = state.games.find(function (x) { return x.id === gameId; });
          if (g) {
            g.status = 'playing';
            persist();
            renderAll();
            showToast(g.title + ' marcado como Jogando.');
          }
        }
      }
    );

    advisorCtrl = Advisor.initAdvisorController(
      {
        modeSelect: $('advisor-mode'),
        moodSelect: $('advisor-mood'),
        timeSelect: $('advisor-time'),
        noteInput: $('advisor-note'),
        geminiBox: $('advisor-gemini-box'),
        keyInput: $('advisor-key'),
        modelSelect: $('advisor-model'),
        scopeSession: $('advisor-scope-session'),
        keyStatus: $('advisor-key-status'),
        clearKeyBtn: $('btn-clear-key'),
        runBtn: $('btn-run-advisor'),
        output: $('advisor-output')
      },
      function () { return state; },
      {
        onClose: function () { $('dialog-advisor').close(); },
        onOpenGame: function (g) { booklet.open(g, getFilteredGames()); },
        onToast: showToast
      }
    );

    bindEvents();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', boot);
})(window);
