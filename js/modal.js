(function (global) {
  'use strict';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function initBookletModal(els, getState, callbacks) {
    let activeId = null;
    let activeOrderIds = [];

    function renderRatingButtons(currentRating) {
      els.ratingBox.replaceChildren();
      for (let star = 1; star <= 5; star++) {
        const b = el('button', 'star-btn' + (star <= currentRating ? ' is-filled' : ''), String(star));
        b.type = 'button';
        b.setAttribute('aria-label', 'Nota ' + star + ' de 5');
        b.setAttribute('aria-pressed', star <= currentRating ? 'true' : 'false');
        b.addEventListener('click', (function (val) {
          return function () {
            if (!activeId) return;
            const next = val === currentRating ? 0 : val;
            callbacks.onUpdateGame(activeId, { rating: next });
            renderRatingButtons(next);
          };
        })(star));
        els.ratingBox.appendChild(b);
      }
      const clearBtn = el('button', 'btn btn-sm star-clear', 'Limpar');
      clearBtn.type = 'button';
      clearBtn.addEventListener('click', function () {
        if (!activeId) return;
        callbacks.onUpdateGame(activeId, { rating: 0 });
        renderRatingButtons(0);
      });
      els.ratingBox.appendChild(clearBtn);
    }

    function renderShelvesChecklist(game) {
      const state = getState();
      els.shelvesBox.replaceChildren();
      if (state.shelves.length === 0) {
        els.shelvesBox.appendChild(el('span', 'muted-note', 'Nenhuma estante exclusiva criada.'));
        return;
      }
      for (let i = 0; i < state.shelves.length; i++) {
        const sh = state.shelves[i];
        const lbl = el('label', 'check-chip');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = Array.isArray(game.shelves) && game.shelves.indexOf(sh.id) !== -1;
        cb.addEventListener('change', (function (shelfId) {
          return function () {
            const g = getState().games.find(function (x) { return x.id === activeId; });
            if (!g) return;
            const nextShelves = new Set(Array.isArray(g.shelves) ? g.shelves : []);
            if (cb.checked) nextShelves.add(shelfId);
            else nextShelves.delete(shelfId);
            callbacks.onUpdateGame(activeId, { shelves: Array.from(nextShelves) });
          };
        })(sh.id));
        lbl.appendChild(cb);
        lbl.appendChild(el('span', '', sh.name));
        els.shelvesBox.appendChild(lbl);
      }
    }

    function populate(game) {
      const state = getState();
      const Catalog = global.EstanteJogos.Catalog;
      global.EstanteJogos.Covers.renderCoverInto(els.cover, game, state.settings.externalCovers);
      els.title.textContent = game.title;
      els.subtitle.textContent = game.subtitle || '';
      els.storeChip.textContent = (Catalog.STORES[game.store] || { label: game.store }).label;
      els.yearChip.textContent = game.year ? String(game.year) : '—';
      els.linuxChip.textContent = (Catalog.LINUX_TIERS[game.linux] || { label: game.linux }).label;
      els.sagaInput.value = game.saga || '';
      els.hoursInput.value = String(game.hours || 0);
      els.statusSelect.value = game.status || 'backlog';
      els.categorySelect.value = game.category || 'indie';
      els.queueCheck.checked = Boolean(game.queue);
      els.notesInput.value = game.notes || '';
      renderRatingButtons(game.rating || 0);
      renderShelvesChecklist(game);

      const pos = activeOrderIds.indexOf(game.id);
      els.navIndex.textContent = pos >= 0 ? (pos + 1) + ' / ' + activeOrderIds.length : '';
      els.prevBtn.disabled = pos <= 0;
      els.nextBtn.disabled = pos < 0 || pos >= activeOrderIds.length - 1;
    }

    function open(game, orderList) {
      activeId = game.id;
      activeOrderIds = Array.isArray(orderList) && orderList.length > 0
        ? orderList.map(function (g) { return g.id; })
        : [game.id];
      populate(game);
      if (typeof els.dialog.showModal === 'function' && !els.dialog.open) {
        els.dialog.showModal();
      }
      global.EstanteJogos.AudioFX.playWoodTick();
    }

    function step(delta) {
      const pos = activeOrderIds.indexOf(activeId);
      const nextPos = pos + delta;
      if (pos < 0 || nextPos < 0 || nextPos >= activeOrderIds.length) return;
      const nextGame = getState().games.find(function (g) { return g.id === activeOrderIds[nextPos]; });
      if (nextGame) {
        activeId = nextGame.id;
        populate(nextGame);
        global.EstanteJogos.AudioFX.playWoodTick();
      }
    }

    els.statusSelect.addEventListener('change', function () {
      if (!activeId) return;
      const nextStatus = els.statusSelect.value;
      callbacks.onUpdateGame(activeId, { status: nextStatus });
      if (nextStatus === 'completed') {
        global.EstanteJogos.AudioFX.playChime();
        global.EstanteJogos.AudioFX.launchConfetti(els.confettiCanvas);
      }
    });

    els.categorySelect.addEventListener('change', function () {
      if (activeId) callbacks.onUpdateGame(activeId, { category: els.categorySelect.value });
    });

    els.hoursInput.addEventListener('change', function () {
      if (activeId) {
        const hrs = Math.max(0, Math.min(2000, Math.round(Number(els.hoursInput.value) || 0)));
        els.hoursInput.value = String(hrs);
        callbacks.onUpdateGame(activeId, { hours: hrs });
      }
    });

    els.sagaInput.addEventListener('change', function () {
      if (activeId) callbacks.onUpdateGame(activeId, { saga: els.sagaInput.value.trim().slice(0, 60) });
    });

    els.queueCheck.addEventListener('change', function () {
      if (activeId) callbacks.onUpdateGame(activeId, { queue: els.queueCheck.checked });
    });

    els.notesInput.addEventListener('change', function () {
      if (activeId) callbacks.onUpdateGame(activeId, { notes: els.notesInput.value.trim().slice(0, 600) });
    });

    els.deleteBtn.addEventListener('click', function () {
      if (!activeId) return;
      if (global.confirm('Remover este jogo da estante?')) {
        const target = activeId;
        activeId = null;
        els.dialog.close();
        callbacks.onDeleteGame(target);
      }
    });

    els.prevBtn.addEventListener('click', function () { step(-1); });
    els.nextBtn.addEventListener('click', function () { step(1); });
    els.closeBtn.addEventListener('click', function () { els.dialog.close(); });

    return {
      open,
      isOpen: function () { return Boolean(els.dialog.open); },
      step,
      close: function () { if (els.dialog.open) els.dialog.close(); }
    };
  }

  global.EstanteJogos = global.EstanteJogos || {};
  global.EstanteJogos.Modal = {
    initBookletModal
  };
})(window);
