(function (global) {
  'use strict';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function filterCandidates(games, filters) {
    return games.filter(function (g) {
      if (filters.category && filters.category !== 'all' && g.category !== filters.category) return false;
      if (filters.store && filters.store !== 'all' && g.store !== filters.store) return false;
      if (filters.status && filters.status !== 'all') {
        if (g.status !== filters.status) return false;
      } else if (g.status === 'completed' || g.status === 'dropped') {
        return false;
      }
      if (filters.linux && filters.linux !== 'all') {
        if (filters.linux === 'native' && g.linux !== 'native') return false;
        if (filters.linux === 'platinum' && g.linux !== 'native' && g.linux !== 'platinum') return false;
      }
      if (filters.maxHours && filters.maxHours > 0 && (Number(g.hours) || 0) > filters.maxHours) {
        return false;
      }
      if (filters.onlyQueue && !g.queue) return false;
      return true;
    });
  }

  function pickSpinResult(candidates, rng) {
    if (candidates.length === 0) return null;
    const r = rng ? rng() : Math.random();
    const idx = Math.min(candidates.length - 1, Math.floor(r * candidates.length));
    return candidates[idx];
  }

  function initRouletteController(elements, getState, callbacks) {
    let spinning = false;
    let lastPicked = null;

    function readFilters() {
      return {
        category: elements.cat.value,
        store: elements.store.value,
        status: elements.status.value,
        linux: elements.linux.value,
        maxHours: Number(elements.maxHours.value) || 0,
        onlyQueue: Boolean(elements.onlyQueue.checked)
      };
    }

    function updatePoolSummary() {
      const pool = filterCandidates(getState().games, readFilters());
      elements.poolCount.textContent = pool.length + (pool.length === 1 ? ' candidato elegível' : ' candidatos elegíveis');
      elements.spinBtn.disabled = spinning || pool.length === 0;
      return pool;
    }

    function renderWinner(game, isFinal) {
      elements.stage.replaceChildren();
      if (!game) {
        elements.stage.appendChild(el('p', 'roulette-idle', 'Nenhum título corresponde aos filtros escolhidos.'));
        elements.winnerActions.hidden = true;
        return;
      }

      const card = el('div', 'roulette-card' + (isFinal ? ' is-winner' : ''));
      const coverBox = el('div', 'roulette-cover');
      global.EstanteJogos.Covers.renderCoverInto(coverBox, game, getState().settings.externalCovers);
      card.appendChild(coverBox);

      const meta = el('div', 'roulette-meta');
      meta.appendChild(el('span', 'store-chip', (global.EstanteJogos.Catalog.STORES[game.store] || { label: game.store }).label));
      meta.appendChild(el('h3', 'roulette-title', game.title));
      const catObj = global.EstanteJogos.Catalog.CATEGORIES.find(function (c) { return c.id === game.category; });
      meta.appendChild(el('p', 'roulette-detail', (catObj ? catObj.label : game.category) + ' · ' + game.hours + 'h estimadas'));
      if (isFinal && game.notes) {
        meta.appendChild(el('p', 'roulette-note', game.notes));
      }
      card.appendChild(meta);
      elements.stage.appendChild(card);

      elements.winnerActions.hidden = !isFinal;
      lastPicked = isFinal ? game : null;
    }

    function spin() {
      const pool = updatePoolSummary();
      if (spinning || pool.length === 0) return;
      spinning = true;
      elements.spinBtn.disabled = true;
      elements.winnerActions.hidden = true;

      const totalSteps = Math.min(20, Math.max(12, pool.length * 2));
      const winner = pickSpinResult(pool);
      let step = 0;

      function tick() {
        step++;
        if (step < totalSteps) {
          const preview = pool[Math.floor(Math.random() * pool.length)];
          renderWinner(preview, false);
          global.EstanteJogos.AudioFX.playRouletteTick();
          const delay = 55 + Math.round((step / totalSteps) * 145);
          setTimeout(tick, delay);
        } else {
          renderWinner(winner, true);
          global.EstanteJogos.AudioFX.playChime();
          spinning = false;
          updatePoolSummary();
        }
      }
      tick();
    }

    [elements.cat, elements.store, elements.status, elements.linux, elements.maxHours, elements.onlyQueue].forEach(function (input) {
      input.addEventListener('change', updatePoolSummary);
    });

    elements.spinBtn.addEventListener('click', spin);

    elements.openBtn.addEventListener('click', function () {
      if (lastPicked && callbacks.onOpenGame) {
        callbacks.onClose();
        callbacks.onOpenGame(lastPicked);
      }
    });

    elements.playBtn.addEventListener('click', function () {
      if (lastPicked && callbacks.onStartPlaying) {
        callbacks.onStartPlaying(lastPicked.id);
        callbacks.onClose();
      }
    });

    return {
      refresh: function () {
        updatePoolSummary();
        if (!lastPicked) {
          elements.stage.replaceChildren(el('p', 'roulette-idle', 'Ajuste os filtros e gire para sortear o próximo jogo da estante.'));
          elements.winnerActions.hidden = true;
        }
      },
      spin
    };
  }

  global.EstanteJogos = global.EstanteJogos || {};
  global.EstanteJogos.Roulette = {
    filterCandidates,
    pickSpinResult,
    initRouletteController
  };
})(window);
