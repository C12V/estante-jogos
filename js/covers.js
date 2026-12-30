(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const TONE_PALETTES = [
    { bg: '#3B1D22', band: '#B83B48', accent: '#E8C587', ink: '#F6EFE6' },
    { bg: '#1B2D3E', band: '#4B79A1', accent: '#DFBE7E', ink: '#F1F4F7' },
    { bg: '#1E332B', band: '#4B9A72', accent: '#E2C57E', ink: '#EEF4F0' },
    { bg: '#2B2438', band: '#7E65A3', accent: '#E2C78E', ink: '#F4F1F8' },
    { bg: '#332C21', band: '#9E7E42', accent: '#F2E0AE', ink: '#F7F2E7' },
    { bg: '#252120', band: '#A85532', accent: '#E8CA8C', ink: '#F5EFE6' },
    { bg: '#1C2B2D', band: '#3C7A80', accent: '#E3C88B', ink: '#EFF5F5' },
    { bg: '#2B2326', band: '#8F4660', accent: '#E6CC91', ink: '#F5EEF1' },
    { bg: '#2C2820', band: '#7E6B3E', accent: '#EBD18E', ink: '#F5F0E4' },
    { bg: '#2A1F1D', band: '#8D493A', accent: '#E8C882', ink: '#F6EFE9' }
  ];

  function svgEl(tag, attrs, text) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i++) {
        node.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function wrapTitle(title, maxChars) {
    const words = String(title || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w;
        if (lines.length === 3) break;
      }
    }
    if (current && lines.length < 4) lines.push(current);
    return lines;
  }

  function createEditorialCoverSVG(game) {
    const pal = TONE_PALETTES[(Math.abs(Number(game.tone) || 0)) % TONE_PALETTES.length];
    const svg = svgEl('svg', {
      xmlns: SVG_NS,
      viewBox: '0 0 240 330',
      class: 'cover-svg',
      role: 'img',
      'aria-label': 'Capa editorial de ' + game.title
    });

    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 240, height: 330, rx: 4, fill: pal.bg }));
    svg.appendChild(svgEl('rect', { x: 10, y: 10, width: 220, height: 310, fill: 'none', stroke: pal.accent, 'stroke-opacity': '0.45', 'stroke-width': 1 }));
    svg.appendChild(svgEl('rect', { x: 14, y: 14, width: 212, height: 302, fill: 'none', stroke: pal.accent, 'stroke-opacity': '0.2', 'stroke-width': 1 }));

    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 12, height: 330, fill: 'rgba(0,0,0,0.28)' }));
    svg.appendChild(svgEl('rect', { x: 10, y: 242, width: 220, height: 22, fill: pal.band, 'fill-opacity': '0.88' }));

    svg.appendChild(svgEl('text', {
      x: 120,
      y: 42,
      'text-anchor': 'middle',
      'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace',
      'font-size': 10,
      'letter-spacing': '2',
      fill: pal.accent
    }, (game.store || 'steam').toUpperCase() + (game.year ? ' · ' + game.year : '')));

    svg.appendChild(svgEl('line', {
      x1: 58, y1: 56, x2: 182, y2: 56,
      stroke: pal.accent, 'stroke-width': 1, 'stroke-opacity': '0.55'
    }));

    const lines = wrapTitle(game.title, 15);
    const fontSize = lines.length >= 3 ? 21 : 24;
    const lineHeight = fontSize + 5;
    const startY = 148 - ((lines.length - 1) * lineHeight) * 0.5;
    for (let i = 0; i < lines.length; i++) {
      svg.appendChild(svgEl('text', {
        x: 122,
        y: (startY + i * lineHeight).toFixed(1),
        'text-anchor': 'middle',
        'font-family': 'Georgia, "Iowan Old Style", serif',
        'font-size': fontSize,
        'font-weight': '700',
        fill: pal.ink
      }, lines[i]));
    }

    if (game.subtitle) {
      svg.appendChild(svgEl('text', {
        x: 122,
        y: (startY + lines.length * lineHeight + 10).toFixed(1),
        'text-anchor': 'middle',
        'font-family': 'system-ui, sans-serif',
        'font-size': 11,
        fill: pal.accent,
        'fill-opacity': '0.9'
      }, String(game.subtitle).slice(0, 28)));
    }

    svg.appendChild(svgEl('text', {
      x: 120,
      y: 257,
      'text-anchor': 'middle',
      'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace',
      'font-size': 9.5,
      'font-weight': '700',
      'letter-spacing': '1.4',
      fill: '#FAF7F2'
    }, game.saga ? game.saga.toUpperCase().slice(0, 22) : String(game.category || 'indie').toUpperCase()));

    svg.appendChild(svgEl('circle', { cx: 120, cy: 290, r: 10, fill: 'none', stroke: pal.accent, 'stroke-width': 1, 'stroke-opacity': '0.5' }));
    svg.appendChild(svgEl('text', {
      x: 120,
      y: 293.5,
      'text-anchor': 'middle',
      'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace',
      'font-size': 8.5,
      fill: pal.accent
    }, (game.hours || 0) + 'h'));

    return svg;
  }

  function renderCoverInto(container, game, allowExternal) {
    container.replaceChildren();
    const fallback = createEditorialCoverSVG(game);
    const Storage = global.EstanteJogos.Storage;
    const explicitUrl = Storage.validateCoverUrl(game.coverUrl);
    const steamUrl = !explicitUrl && allowExternal && game.steamAppId && /^\d+$/.test(game.steamAppId)
      ? 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/' + game.steamAppId + '/library_600x900.jpg'
      : '';
    const candidate = explicitUrl || (allowExternal ? steamUrl : '');

    if (!candidate) {
      container.appendChild(fallback);
      return;
    }

    const img = document.createElement('img');
    img.className = 'cover-img';
    img.alt = 'Capa de ' + game.title;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', function () {
      container.replaceChildren(fallback);
    });
    img.src = candidate;
    container.appendChild(img);
  }

  global.EstanteJogos = global.EstanteJogos || {};
  global.EstanteJogos.Covers = {
    TONE_PALETTES,
    createEditorialCoverSVG,
    renderCoverInto
  };
})(window);
