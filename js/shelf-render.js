(function (global) {
  'use strict';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function spineWidthClass(hours) {
    const h = Number(hours) || 0;
    if (h >= 60) return 'xl';
    if (h >= 30) return 'lg';
    if (h >= 12) return 'md';
    return 'sm';
  }

  function spineHeightClass(game) {
    if (game.rating === 5) return 'deluxe';
    const seed = Math.abs((game.year || 2020) + game.title.length) % 3;
    if (seed === 0) return 'short';
    if (seed === 1) return 'std';
    return 'tall';
  }

  function formatStars(rating) {
    const r = Math.max(0, Math.min(5, Number(rating) || 0));
    if (r === 0) return 'Sem nota';
    return r + '/5';
  }

  function createSpineElement(game, callbacks) {
    const btn = el('button', 'spine');
    btn.type = 'button';
    btn.dataset.gameId = game.id;
    btn.dataset.spineTone = String((Math.abs(Number(game.tone) || 0)) % 10);
    btn.dataset.spineW = spineWidthClass(game.hours);
    btn.dataset.spineH = spineHeightClass(game);
    btn.dataset.store = game.store || 'steam';
    btn.dataset.status = game.status || 'backlog';
    btn.setAttribute('aria-label', game.title + ' (' + game.hours + 'h, ' + game.store + ')');

    if (game.status === 'playing') {
      btn.appendChild(el('span', 'spine-ribbon'));
    }

    btn.appendChild(el('span', 'spine-band-top'));
    btn.appendChild(el('span', 'spine-title', game.title));
    btn.appendChild(el('span', 'spine-meta', game.hours + 'h'));
    btn.appendChild(el('span', 'spine-band-bottom'));

    btn.addEventListener('pointerenter', function () {
      if (callbacks.onInspect) callbacks.onInspect(game);
    });
    btn.addEventListener('focus', function () {
      if (callbacks.onInspect) callbacks.onInspect(game);
    });
    btn.addEventListener('click', function () {
      if (callbacks.onOpen) callbacks.onOpen(game);
    });

    return btn;
  }

  function renderPhysicalShelves(container, games, callbacks) {
    container.replaceChildren();
    const Catalog = global.EstanteJogos.Catalog;

    if (games.length === 0) {
      const empty = el('div', 'empty-shelf');
      empty.appendChild(el('h3', '', 'Nenhum jogo corresponde aos filtros atuais.'));
      empty.appendChild(el('p', '', 'Ajuste a busca, limpe os filtros ou adicione um novo jogo à estante.'));
      container.appendChild(empty);
      return;
    }

    const grid = el('div', 'shelves-grid');
    for (let i = 0; i < Catalog.CATEGORIES.length; i++) {
      const cat = Catalog.CATEGORIES[i];
      const bucket = games.filter(function (g) { return g.category === cat.id; });
      if (bucket.length === 0) continue;

      const unit = el('section', 'shelf-unit');
      const head = el('div', 'shelf-head');
      const titleGroup = el('div', 'shelf-title-group');
      titleGroup.appendChild(el('h2', 'shelf-title', cat.label));
      titleGroup.appendChild(el('span', 'shelf-sub', cat.subtitle));
      head.appendChild(titleGroup);
      head.appendChild(el('span', 'shelf-count', bucket.length + (bucket.length === 1 ? ' título' : ' títulos')));
      unit.appendChild(head);

      const bay = el('div', 'shelf-bay');
      const row = el('div', 'spine-row');
      for (let j = 0; j < bucket.length; j++) {
        row.appendChild(createSpineElement(bucket[j], callbacks));
      }
      bay.appendChild(row);
      bay.appendChild(el('div', 'shelf-lip'));
      unit.appendChild(bay);
      grid.appendChild(unit);
    }
    container.appendChild(grid);
  }

  function renderCustomShelves(container, state, filteredGames, callbacks) {
    container.replaceChildren();
    const header = el('div', 'view-toolbar');
    const info = el('div', '');
    info.appendChild(el('h2', 'view-heading', 'Estantes Exclusivas'));
    info.appendChild(el('p', 'view-sub', 'Coleções temáticas personalizadas criadas por você.'));
    header.appendChild(info);

    const newBtn = el('button', 'btn btn-primary', 'Nova estante');
    newBtn.type = 'button';
    newBtn.addEventListener('click', function () {
      if (callbacks.onNewShelf) callbacks.onNewShelf();
    });
    header.appendChild(newBtn);
    container.appendChild(header);

    if (state.shelves.length === 0) {
      const empty = el('div', 'empty-shelf');
      empty.appendChild(el('h3', '', 'Nenhuma estante exclusiva criada.'));
      empty.appendChild(el('p', '', 'Crie coleções como "Co-op de sofá", "Clássicos" ou "Para jogar em outubro".'));
      container.appendChild(empty);
      return;
    }

    for (let i = 0; i < state.shelves.length; i++) {
      const shelf = state.shelves[i];
      const members = filteredGames.filter(function (g) {
        return Array.isArray(g.shelves) && g.shelves.indexOf(shelf.id) !== -1;
      });

      const unit = el('section', 'shelf-unit');
      const head = el('div', 'shelf-head');
      const tg = el('div', 'shelf-title-group');
      tg.appendChild(el('h3', 'shelf-title', shelf.name));
      if (shelf.description) tg.appendChild(el('span', 'shelf-sub', shelf.description));
      head.appendChild(tg);

      const actions = el('div', 'shelf-head-actions');
      actions.appendChild(el('span', 'shelf-count', members.length + (members.length === 1 ? ' título' : ' títulos')));
      const delBtn = el('button', 'btn btn-sm btn-danger-ghost', 'Remover estante');
      delBtn.type = 'button';
      delBtn.addEventListener('click', function () {
        if (callbacks.onDeleteShelf) callbacks.onDeleteShelf(shelf.id);
      });
      actions.appendChild(delBtn);
      head.appendChild(actions);
      unit.appendChild(head);

      const bay = el('div', 'shelf-bay');
      if (members.length === 0) {
        bay.appendChild(el('p', 'shelf-empty-note', 'Abra qualquer jogo no Manual do Jogador para incluí-lo nesta estante.'));
      } else {
        const row = el('div', 'spine-row');
        for (let j = 0; j < members.length; j++) {
          row.appendChild(createSpineElement(members[j], callbacks));
        }
        bay.appendChild(row);
      }
      bay.appendChild(el('div', 'shelf-lip'));
      unit.appendChild(bay);
      container.appendChild(unit);
    }
  }

  function renderWishlist(container, wishlist, callbacks) {
    container.replaceChildren();
    const Catalog = global.EstanteJogos.Catalog;

    const header = el('div', 'view-toolbar');
    const info = el('div', '');
    info.appendChild(el('h2', 'view-heading', 'Futuros & Lista de Desejos'));
    info.appendChild(el('p', 'view-sub', 'Lançamentos aguardados e compras planejadas fora do backlog atual.'));
    header.appendChild(info);

    const addBtn = el('button', 'btn btn-primary', 'Adicionar desejo');
    addBtn.type = 'button';
    addBtn.addEventListener('click', function () {
      if (callbacks.onNewWish) callbacks.onNewWish();
    });
    header.appendChild(addBtn);
    container.appendChild(header);

    if (wishlist.length === 0) {
      const empty = el('div', 'empty-shelf');
      empty.appendChild(el('h3', '', 'Lista de desejos vazia.'));
      empty.appendChild(el('p', '', 'Registre títulos futuros para acompanhar e mover para a estante quando lançar.'));
      container.appendChild(empty);
      return;
    }

    const grid = el('div', 'wish-grid');
    for (let i = 0; i < wishlist.length; i++) {
      const w = wishlist[i];
      const card = el('article', 'wish-card');
      const top = el('div', 'wish-top');
      top.appendChild(el('span', 'store-chip', (Catalog.STORES[w.store] || Catalog.STORES.steam).label));
      top.appendChild(el('span', 'wish-window', w.window || 'A definir'));
      card.appendChild(top);
      card.appendChild(el('h3', 'wish-title', w.title));
      if (w.saga) card.appendChild(el('span', 'wish-saga', 'Saga: ' + w.saga));
      if (w.notes) card.appendChild(el('p', 'wish-notes', w.notes));

      const acts = el('div', 'wish-actions');
      const promoteBtn = el('button', 'btn btn-sm btn-primary', 'Mover para Estante');
      promoteBtn.type = 'button';
      promoteBtn.addEventListener('click', function () {
        if (callbacks.onPromoteWish) callbacks.onPromoteWish(w);
      });
      const delBtn = el('button', 'btn btn-sm btn-danger-ghost', 'Remover');
      delBtn.type = 'button';
      delBtn.addEventListener('click', function () {
        if (callbacks.onDeleteWish) callbacks.onDeleteWish(w.id);
      });
      acts.appendChild(promoteBtn);
      acts.appendChild(delBtn);
      card.appendChild(acts);
      grid.appendChild(card);
    }
    container.appendChild(grid);
  }

  function renderSagas(container, games, wishlist, callbacks) {
    container.replaceChildren();
    const header = el('div', 'view-toolbar');
    const info = el('div', '');
    info.appendChild(el('h2', 'view-heading', 'Sagas & Continuações'));
    info.appendChild(el('p', 'view-sub', 'Progresso consolidado das séries presentes na sua biblioteca.'));
    header.appendChild(info);
    container.appendChild(header);

    const map = new Map();
    for (let i = 0; i < games.length; i++) {
      const g = games[i];
      if (!g.saga) continue;
      if (!map.has(g.saga)) map.set(g.saga, { name: g.saga, owned: [], future: [] });
      map.get(g.saga).owned.push(g);
    }
    for (let i = 0; i < wishlist.length; i++) {
      const w = wishlist[i];
      if (!w.saga) continue;
      if (!map.has(w.saga)) map.set(w.saga, { name: w.saga, owned: [], future: [] });
      map.get(w.saga).future.push(w);
    }

    const sagas = Array.from(map.values()).sort(function (a, b) {
      return a.name.localeCompare(b.name, 'pt-BR');
    });

    if (sagas.length === 0) {
      const empty = el('div', 'empty-shelf');
      empty.appendChild(el('h3', '', 'Nenhuma saga agrupada ainda.'));
      empty.appendChild(el('p', '', 'Defina o campo Saga no Manual do Jogador para acompanhar sequências.'));
      container.appendChild(empty);
      return;
    }

    const grid = el('div', 'saga-grid');
    for (let i = 0; i < sagas.length; i++) {
      const s = sagas[i];
      s.owned.sort(function (a, b) { return (a.sagaOrder || 0) - (b.sagaOrder || 0); });
      const done = s.owned.filter(function (g) { return g.status === 'completed'; }).length;
      const total = s.owned.length;

      const card = el('article', 'saga-card');
      const head = el('div', 'saga-head');
      head.appendChild(el('h3', 'saga-title', s.name));
      head.appendChild(el('span', 'saga-ratio', done + '/' + total + ' zerados'));
      card.appendChild(head);

      const prog = document.createElement('progress');
      prog.className = 'saga-progress';
      prog.max = Math.max(1, total);
      prog.value = done;
      card.appendChild(prog);

      const list = el('div', 'saga-items');
      for (let j = 0; j < s.owned.length; j++) {
        const g = s.owned[j];
        const row = el('button', 'saga-item');
        row.type = 'button';
        row.dataset.status = g.status;
        const left = el('span', 'saga-item-title', (g.sagaOrder ? '#' + g.sagaOrder + ' ' : '') + g.title);
        const right = el('span', 'status-tag', (global.EstanteJogos.Catalog.STATUSES[g.status] || { label: g.status }).label);
        right.dataset.status = g.status;
        row.appendChild(left);
        row.appendChild(right);
        row.addEventListener('click', function () {
          if (callbacks.onOpen) callbacks.onOpen(g);
        });
        list.appendChild(row);
      }
      for (let k = 0; k < s.future.length; k++) {
        const f = s.future[k];
        const row = el('div', 'saga-item is-future');
        row.appendChild(el('span', 'saga-item-title', f.title));
        row.appendChild(el('span', 'status-tag', 'Futuro'));
        list.appendChild(row);
      }
      card.appendChild(list);
      grid.appendChild(card);
    }
    container.appendChild(grid);
  }

  function renderTableView(container, games, sortState, callbacks) {
    container.replaceChildren();
    const Catalog = global.EstanteJogos.Catalog;

    if (games.length === 0) {
      const empty = el('div', 'empty-shelf');
      empty.appendChild(el('h3', '', 'Nenhum jogo na lista atual.'));
      container.appendChild(empty);
      return;
    }

    const sorted = games.slice().sort(function (a, b) {
      const dir = sortState.dir === 'desc' ? -1 : 1;
      const key = sortState.key;
      if (key === 'hours' || key === 'rating' || key === 'year') {
        return ((Number(a[key]) || 0) - (Number(b[key]) || 0)) * dir;
      }
      return String(a[key] || '').localeCompare(String(b[key] || ''), 'pt-BR') * dir;
    });

    const wrap = el('div', 'table-wrap');
    const table = el('table', 'catalog-table');
    const thead = el('thead');
    const hr = el('tr');
    const cols = [
      ['title', 'Título'],
      ['store', 'Loja'],
      ['category', 'Ritmo'],
      ['status', 'Status'],
      ['hours', 'Horas'],
      ['rating', 'Nota'],
      ['linux', 'Linux']
    ];
    for (let i = 0; i < cols.length; i++) {
      const th = el('th');
      const btn = el('button', 'sort-btn', cols[i][1] + (sortState.key === cols[i][0] ? (sortState.dir === 'asc' ? ' ↑' : ' ↓') : ''));
      btn.type = 'button';
      btn.addEventListener('click', (function (k) {
        return function () {
          if (callbacks.onSort) callbacks.onSort(k);
        };
      })(cols[i][0]));
      th.appendChild(btn);
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (let i = 0; i < sorted.length; i++) {
      const g = sorted[i];
      const tr = el('tr', 'catalog-row');
      tr.addEventListener('click', function () {
        if (callbacks.onOpen) callbacks.onOpen(g);
      });

      const tdTitle = el('td', 'cell-title');
      tdTitle.appendChild(el('strong', '', g.title));
      if (g.saga) tdTitle.appendChild(el('span', 'cell-sub', ' · ' + g.saga));
      tr.appendChild(tdTitle);
      tr.appendChild(el('td', '', (Catalog.STORES[g.store] || { label: g.store }).label));
      const catObj = Catalog.CATEGORIES.find(function (c) { return c.id === g.category; });
      tr.appendChild(el('td', '', catObj ? catObj.label : g.category));
      const tdStatus = el('td');
      const st = el('span', 'status-tag', (Catalog.STATUSES[g.status] || { label: g.status }).label);
      st.dataset.status = g.status;
      tdStatus.appendChild(st);
      tr.appendChild(tdStatus);
      tr.appendChild(el('td', 'cell-num', g.hours + 'h'));
      tr.appendChild(el('td', 'cell-num', formatStars(g.rating)));
      tr.appendChild(el('td', '', (Catalog.LINUX_TIERS[g.linux] || { label: g.linux }).label));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    container.appendChild(wrap);
  }

  global.EstanteJogos = global.EstanteJogos || {};
  global.EstanteJogos.ShelfRender = {
    spineWidthClass,
    spineHeightClass,
    formatStars,
    renderPhysicalShelves,
    renderCustomShelves,
    renderWishlist,
    renderSagas,
    renderTableView
  };
})(window);
