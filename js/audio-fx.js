(function (global) {
  'use strict';

  let audioCtx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    const Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      try {
        audioCtx = new Ctx();
      } catch (_err) {
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () { return; });
    }
    return audioCtx;
  }

  function playTone(freqStart, freqEnd, durationSec, gainPeak, type) {
    const ctx = ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationSec);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch (_err) {
      return;
    }
  }

  function playWoodTick() {
    playTone(280, 120, 0.055, 0.06, 'triangle');
  }

  function playRouletteTick() {
    playTone(540, 320, 0.038, 0.045, 'square');
  }

  function playChime() {
    playTone(523.25, 523.25, 0.28, 0.06, 'sine');
    setTimeout(function () { playTone(659.25, 659.25, 0.34, 0.055, 'sine'); }, 90);
    setTimeout(function () { playTone(783.99, 783.99, 0.48, 0.05, 'sine'); }, 180);
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
  }

  function launchConfetti(canvas) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const w = (canvas.width = global.innerWidth || 1280);
    const h = (canvas.height = global.innerHeight || 720);
    const colors = ['#C8A45D', '#B83B48', '#4B9A72', '#F2ECE1', '#5B92E5'];
    const particles = [];
    for (let i = 0; i < 68; i++) {
      particles.push({
        x: w * (0.28 + Math.random() * 0.44),
        y: h * 0.28 + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 9,
        vy: -5 - Math.random() * 7,
        size: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.22,
        color: colors[i % colors.length],
        life: 0
      });
    }

    let rafId = 0;
    function frame() {
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.life++;
        if (p.life > 110) continue;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.26;
        p.vx *= 0.992;
        p.rot += p.vrot;
        alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, 1 - p.life / 110);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
        ctx.restore();
      }
      if (alive > 0) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
        cancelAnimationFrame(rafId);
      }
    }
    rafId = requestAnimationFrame(frame);
  }

  global.EstanteJogos = global.EstanteJogos || {};
  global.EstanteJogos.AudioFX = {
    setEnabled,
    playWoodTick,
    playRouletteTick,
    playChime,
    launchConfetti
  };
})(window);
