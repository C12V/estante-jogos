(function (global) {
  'use strict';

  const ALLOWED_MODELS = new Set(['gemini-2.5-flash-lite', 'gemini-2.5-flash']);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function scoreLocal(games, mood, timeSlot) {
    const sagaProgress = new Map();
    for (let i = 0; i < games.length; i++) {
      const g = games[i];
      if (!g.saga) continue;
      if (!sagaProgress.has(g.saga)) sagaProgress.set(g.saga, { total: 0, done: 0 });
      const entry = sagaProgress.get(g.saga);
      entry.total++;
      if (g.status === 'completed') entry.done++;
    }

    const candidates = games.filter(function (g) {
      return g.status === 'backlog' || g.status === 'paused' || g.status === 'playing';
    });

    const scored = candidates.map(function (g) {
      let score = 0;
      const reasons = [];

      if (g.moods && g.moods.indexOf(mood) !== -1) {
        score += 36;
        reasons.push('combina com o clima "' + mood + '"');
      }

      const h = Number(g.hours) || 12;
      if (timeSlot === '30m') {
        if (h <= 10 || g.category === 'curto' || g.category === 'estrategia' || g.title === 'Hades') {
          score += 24;
          reasons.push('funciona bem em sessões curtas (' + h + 'h no total)');
        } else if (h > 40) {
          score -= 10;
        }
      } else if (timeSlot === '2h') {
        if (h >= 6 && h <= 24) {
          score += 20;
          reasons.push('ritmo ideal para sessões de 1 a 2 horas');
        }
      } else if (timeSlot === 'fim-de-semana') {
        if (h <= 16) {
          score += 26;
          reasons.push('dá para avançar forte ou fechar em um fim de semana (' + h + 'h)');
        } else if (h >= 30) {
          score += 12;
          reasons.push('ótimo para mergulhar com tempo livre');
        }
      }

      if (g.status === 'playing') {
        score += 18;
        reasons.push('já está em andamento na estante');
      } else if (g.status === 'paused') {
        score += 14;
        reasons.push('foi pausado e merece retomada');
      }

      if (g.queue) {
        score += 16;
        reasons.push('está marcado na sua fila de prioridade');
      }

      if (g.saga && sagaProgress.has(g.saga)) {
        const sp = sagaProgress.get(g.saga);
        if (sp.done > 0 && g.status !== 'completed') {
          score += 22;
          reasons.push('continua a saga ' + g.saga + ' (' + sp.done + '/' + sp.total + ' zerado)');
        }
      }

      if (g.linux === 'native') {
        score += 4;
      }

      if (reasons.length === 0) {
        reasons.push('bom equilíbrio entre tempo estimado (' + h + 'h) e gênero');
      }

      return {
        game: g,
        score,
        reason: reasons.slice(0, 2).join('; ') + '.'
      };
    });

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return (a.game.hours || 0) - (b.game.hours || 0);
    });

    return scored.slice(0, 3);
  }

  function buildGeminiPrompt(games, mood, timeSlot, extraNote) {
    const compact = games
      .filter(function (g) { return g.status !== 'dropped' && g.status !== 'completed'; })
      .slice(0, 35)
      .map(function (g) {
        return '- ' + g.title + ' [' + g.category + ', ' + g.status + ', ' + g.hours + 'h' + (g.saga ? ', saga: ' + g.saga : '') + (g.queue ? ', fila' : '') + ']';
      })
      .join('\n');

    return [
      'Você é um curador conciso de biblioteca de jogos. Responda em português do Brasil.',
      'Clima desejado: ' + mood + '. Tempo disponível: ' + timeSlot + '.',
      extraNote ? 'Observação do jogador: ' + extraNote.slice(0, 240) : '',
      'Jogos elegíveis da estante:',
      compact,
      'Recomende exatamente 3 títulos da lista acima, com justificativa curta (1 frase cada).'
    ].filter(Boolean).join('\n');
  }

  async function callGeminiBYOK(apiKey, model, promptText) {
    const safeModel = ALLOWED_MODELS.has(model) ? model : 'gemini-2.5-flash-lite';
    const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(safeModel) + ':generateContent';

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: 450 }
      })
    });

    if (!resp.ok) {
      throw new Error('Falha na API Gemini (HTTP ' + resp.status + '). Verifique sua chave e modelo.');
    }

    const data = await resp.json();
    const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    if (!Array.isArray(parts) || parts.length === 0) {
      throw new Error('Resposta vazia do serviço externo.');
    }
    return parts.map(function (p) { return typeof p.text === 'string' ? p.text : ''; }).join('\n').trim();
  }

  function renderLocalResults(container, picks, callbacks) {
    container.replaceChildren();
    if (picks.length === 0) {
      container.appendChild(el('p', 'advisor-empty', 'Não há jogos pendentes na estante para recomendar.'));
      return;
    }

    for (let i = 0; i < picks.length; i++) {
      const p = picks[i];
      const card = el('article', 'advisor-pick');
      const head = el('div', 'advisor-pick-head');
      head.appendChild(el('span', 'advisor-rank', '#' + (i + 1)));
      head.appendChild(el('strong', 'advisor-title', p.game.title));
      head.appendChild(el('span', 'advisor-hours', p.game.hours + 'h'));
      card.appendChild(head);
      card.appendChild(el('p', 'advisor-reason', p.reason.charAt(0).toUpperCase() + p.reason.slice(1)));

      const openBtn = el('button', 'btn btn-sm', 'Abrir Manual');
      openBtn.type = 'button';
      openBtn.addEventListener('click', function () {
        if (callbacks.onOpenGame) {
          callbacks.onClose();
          callbacks.onOpenGame(p.game);
        }
      });
      card.appendChild(openBtn);
      container.appendChild(card);
    }
  }

  function initAdvisorController(elements, getState, callbacks) {
    const Storage = global.EstanteJogos.Storage;

    function hydrateKeyUI() {
      const stored = Storage.getStoredApiKey();
      elements.keyInput.value = stored.key || '';
      elements.scopeSession.checked = stored.scope !== 'local';
      elements.modelSelect.value = Storage.getStoredModel();
      elements.keyStatus.textContent = stored.key
        ? 'Chave ativa (' + (stored.scope === 'local' ? 'localStorage' : 'sessão atual') + ')'
        : 'Nenhuma chave salva — operando 100% offline.';
    }

    function syncMode() {
      const isGemini = elements.modeSelect.value === 'gemini';
      elements.geminiBox.hidden = !isGemini;
      elements.runBtn.textContent = isGemini ? 'Consultar via Gemini (BYOK)' : 'Sugerir próximos jogos';
    }

    async function run() {
      const state = getState();
      const mood = elements.moodSelect.value;
      const timeSlot = elements.timeSelect.value;
      const extraNote = elements.noteInput.value.trim();

      if (elements.modeSelect.value === 'local') {
        const picks = scoreLocal(state.games, mood, timeSlot);
        renderLocalResults(elements.output, picks, callbacks);
        return;
      }

      const apiKey = elements.keyInput.value.trim();
      const model = elements.modelSelect.value;
      const scope = elements.scopeSession.checked ? 'session' : 'local';
      if (!apiKey) {
        elements.output.replaceChildren(el('p', 'advisor-error', 'Informe sua chave pessoal do Google AI Studio ou alterne para o modo Local Offline.'));
        return;
      }

      Storage.saveApiKey(apiKey, scope);
      Storage.saveStoredModel(model);
      hydrateKeyUI();

      elements.runBtn.disabled = true;
      elements.output.replaceChildren(el('p', 'advisor-empty', 'Consultando modelo selecionado...'));
      try {
        const promptText = buildGeminiPrompt(state.games, mood, timeSlot, extraNote);
        const text = await callGeminiBYOK(apiKey, model, promptText);
        const box = el('div', 'advisor-text-response');
        text.split(/\n+/).forEach(function (line) {
          const clean = line.trim();
          if (clean) box.appendChild(el('p', '', clean));
        });
        elements.output.replaceChildren(box);
      } catch (err) {
        elements.output.replaceChildren(el('p', 'advisor-error', err.message || 'Erro ao consultar a API.'));
      } finally {
        elements.runBtn.disabled = false;
      }
    }

    elements.modeSelect.addEventListener('change', syncMode);
    elements.runBtn.addEventListener('click', run);
    elements.clearKeyBtn.addEventListener('click', function () {
      Storage.clearApiKey();
      hydrateKeyUI();
      if (callbacks.onToast) callbacks.onToast('Chave de API removida do navegador.');
    });

    hydrateKeyUI();
    syncMode();

    return {
      refresh: function () {
        hydrateKeyUI();
        syncMode();
      }
    };
  }

  global.EstanteJogos = global.EstanteJogos || {};
  global.EstanteJogos.Advisor = {
    ALLOWED_MODELS,
    scoreLocal,
    buildGeminiPrompt,
    callGeminiBYOK,
    initAdvisorController
  };
})(window);
