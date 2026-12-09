/* Small players for the sample cards: pose skeleton animation, vital-sign trace, prediction bars.
   Data formats are documented in data/README.md. */
(function () {
  'use strict';

  // Colours of the paper figures (pic/code/style.py: seaborn deep; frame #5F5F5F, grid #E3E3E3, ink #262626).
  const PRED = '#4c72b0', REF = '#262626', FRAME = '#5f5f5f', GRID = '#e3e3e3', INK = '#262626';

  function el(tag, attrs, children) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else e.setAttribute(k, v);
      }
    }
    (children || []).forEach(c => c && e.appendChild(c));
    return e;
  }

  function pct(x) {
    if (x === null || x === undefined || Number.isNaN(x)) return '–';
    if (x < 0.001) return '<0.1%';
    if (x > 0.999) return '>99.9%';
    return (100 * x).toFixed(1) + '%';
  }

  function fmt(x, d) {
    return (x === null || x === undefined || Number.isNaN(x)) ? '–' : Number(x).toFixed(d);
  }

  /* ---------------------------------------------------------------- pose */

  // Bones are matched by joint name, so the player works with any joint order.
  const BONES = [
    ['head', 'neck'],
    ['neck', 'r_shoulder'], ['r_shoulder', 'r_elbow'], ['r_elbow', 'r_wrist'],
    ['neck', 'l_shoulder'], ['l_shoulder', 'l_elbow'], ['l_elbow', 'l_wrist'],
    ['r_shoulder', 'r_hip'], ['l_shoulder', 'l_hip'], ['r_hip', 'l_hip'],
    ['r_hip', 'r_knee'], ['r_knee', 'r_ankle'],
    ['l_hip', 'l_knee'], ['l_knee', 'l_ankle'],
  ];

  function normJoint(name) {
    return String(name).toLowerCase().trim()
      .replace(/[\s-]+/g, '_')
      .replace(/^right_?/, 'r_').replace(/^left_?/, 'l_')
      .replace(/_right$/, '').replace(/_left$/, '');
  }

  function boneIndex(joints, edges) {
    if (Array.isArray(edges) && edges.length) return edges;
    const idx = {};
    joints.forEach((j, i) => { idx[normJoint(j)] = i; });
    return BONES.filter(([a, b]) => a in idx && b in idx).map(([a, b]) => [idx[a], idx[b]]);
  }

  function posePlayer(data) {
    const W = 512, H = 512;
    const size = data.image_size || [256, 256];
    const sx = W / size[0], sy = H / size[1];
    const joints = data.joints || [];
    const bones = boneIndex(joints, data.edges);
    const frames = data.frames || [];
    const fps = data.fps || 10;

    const canvas = el('canvas', { width: W, height: H, role: 'img', 'aria-label': 'Predicted and reference skeletons' });
    const play = el('button', { type: 'button', text: 'Pause' });
    const slider = el('input', { type: 'range', min: '0', max: String(Math.max(frames.length - 1, 0)), value: '0', 'aria-label': 'Frame' });
    const readout = el('span', { class: 'readout' });
    const legend = el('div', { class: 'legend' }, [
      el('span', {}, [el('i', { style: 'background:' + PRED }), el('b', { text: 'RadarPrism' })]),
      el('span', {}, [el('i', { style: 'background:' + REF }), document.createTextNode(data.gt_label || 'Reference')]),
    ]);
    const box = el('div', { class: 'player' }, [canvas, el('div', { class: 'controls' }, [play, slider, readout]), legend]);

    const ctx = canvas.getContext('2d');
    let i = 0, playing = true, last = 0;

    function drawSkel(pts, color, width) {
      if (!pts) return;
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
      bones.forEach(([a, b]) => {
        const p = pts[a], q = pts[b];
        if (!p || !q) return;
        ctx.beginPath(); ctx.moveTo(p[0] * sx, p[1] * sy); ctx.lineTo(q[0] * sx, q[1] * sy); ctx.stroke();
      });
      pts.forEach(p => { if (p) { ctx.beginPath(); ctx.arc(p[0] * sx, p[1] * sy, width * 0.9, 0, 2 * Math.PI); ctx.fill(); } });
    }

    function draw() {
      const f = frames[i];
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = GRID; ctx.lineWidth = 1;
      for (let g = 0; g <= W; g += W / 8) { ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, H); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(W, g); ctx.stroke(); }
      if (!f) return;
      drawSkel(f.gt, REF, 4);
      drawSkel(f.pred, PRED, 4);
      slider.value = String(i);
      readout.textContent = 't = ' + fmt(f.t, 1) + ' s' + (f.mpjpe_px !== undefined ? ', MPJPE ' + fmt(f.mpjpe_px, 1) + ' px' : '');
    }

    function tick(ts) {
      if (!box.isConnected) return;
      if (playing && frames.length && ts - last >= 1000 / fps) {
        last = ts; i = (i + 1) % frames.length; draw();
      }
      requestAnimationFrame(tick);
    }

    play.addEventListener('click', () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; });
    slider.addEventListener('input', () => { i = Number(slider.value); playing = false; play.textContent = 'Play'; draw(); });

    draw();
    requestAnimationFrame(tick);
    if (data.mpjpe_mean_px !== undefined) {
      box.appendChild(el('p', { class: 'cap', text: 'Mean MPJPE over this clip: ' + fmt(data.mpjpe_mean_px, 1) + ' px' }));
    }
    return box;
  }

  /* ---------------------------------------------------------------- vital signs */

  // Estimate, reference and absolute error for respiration, heart rate and range.
  function vitalsMetrics(data) {
    const metric = (name, obj, d, unit) => el('div', { class: 'metric' }, [
      document.createTextNode(name),
      el('b', { text: fmt(obj && obj.est, d) + ' ' + unit }),
      el('span', { class: 'err' }, [
        document.createTextNode('reference ' + fmt(obj && obj.ref, d)),
        obj && obj.est !== undefined && obj.ref !== undefined ? el('br') : null,
        obj && obj.est !== undefined && obj.ref !== undefined ? document.createTextNode('error ' + fmt(Math.abs(obj.est - obj.ref), d)) : null]),
    ]);
    return el('div', { class: 'metrics' }, [
      metric('Respiration', data.resp, 1, 'bpm'),
      metric('Heart rate', data.hr, 1, 'bpm'),
      metric('Range', data.range_cm, 1, 'cm'),
    ]);
  }

  function vitalsPlayer(data) {
    const W = 720, H = 300;
    const s = data.series || {};
    const t = s.t || [], y = s.disp_mm || [];
    const hr = data.hr_track || {};
    const T = t.length ? t[t.length - 1] : (data.duration_s || 60);

    const canvas = el('canvas', { width: W, height: H, class: 'trace', role: 'img', 'aria-label': 'Chest displacement and heart-rate track' });
    const play = el('button', { type: 'button', text: 'Pause' });
    const readout = el('span', { class: 'readout' });
    const box = el('div', { class: 'player' }, [canvas, el('div', { class: 'controls' }, [play, el('span', { style: 'flex:1' }), readout])]);

    box.appendChild(vitalsMetrics(data));

    const ctx = canvas.getContext('2d');
    const pad = { l: 46, r: 12, t: 22, b: 26 };
    const top = { y0: pad.t, h: (H - pad.t - pad.b) * 0.55 - 10 };
    const bot = { y0: pad.t + top.h + 30, h: (H - pad.t - pad.b) * 0.45 - 20 };
    const xs = v => pad.l + (v / T) * (W - pad.l - pad.r);
    const ymin = Math.min(...y, 0), ymax = Math.max(...y, 0.1);
    const ys = v => top.y0 + top.h - (v - ymin) / (ymax - ymin || 1) * top.h;
    const hb = (hr.bpm || []).concat(hr.ref_bpm || []).filter(v => v !== null);
    const hmin = hb.length ? Math.floor(Math.min(...hb) - 5) : 45, hmax = hb.length ? Math.ceil(Math.max(...hb) + 5) : 150;
    const hs = v => bot.y0 + bot.h - (v - hmin) / (hmax - hmin || 1) * bot.h;

    let cursor = 0, playing = true, lastTs = 0;
    const speed = 4;   // seconds of recording per second of playback

    function line(tt, vv, sx, sy, color, w) {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath();
      let started = false;
      for (let k = 0; k < tt.length; k++) {
        if (vv[k] === null || vv[k] === undefined) { started = false; continue; }
        const X = sx(tt[k]), Y = sy(vv[k]);
        if (!started) { ctx.moveTo(X, Y); started = true; } else ctx.lineTo(X, Y);
      }
      ctx.stroke();
    }

    function draw() {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.font = 'bold 13px Arial'; ctx.fillStyle = INK;
      ctx.fillText('Displacement (mm)', pad.l, top.y0 - 7);
      ctx.fillText('Heart rate (bpm)', pad.l, bot.y0 - 7);
      ctx.font = '12px Arial';
      if (hr.t) {
        const lx = W - pad.r - 210, ly = bot.y0 - 11;
        ctx.strokeStyle = PRED; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 22, ly); ctx.stroke();
        ctx.font = 'bold 12px Arial'; ctx.fillStyle = INK; ctx.fillText('RadarPrism', lx + 27, ly + 4);
        if (hr.ref_bpm) {
          ctx.strokeStyle = REF; ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(lx + 110, ly); ctx.lineTo(lx + 132, ly); ctx.stroke(); ctx.setLineDash([]);
          ctx.font = '12px Arial'; ctx.fillText('Reference', lx + 137, ly + 4);
        }
        ctx.font = '12px Arial';
      }
      ctx.strokeStyle = FRAME; ctx.lineWidth = 1;
      [top, bot].forEach(p => { ctx.strokeRect(pad.l, p.y0, W - pad.l - pad.r, p.h); });
      ctx.fillText(fmt(ymax, 1), 4, top.y0 + 10); ctx.fillText(fmt(ymin, 1), 4, top.y0 + top.h);
      ctx.fillText(String(hmax), 4, bot.y0 + 10); ctx.fillText(String(hmin), 4, bot.y0 + bot.h);
      for (let s0 = 0; s0 <= T; s0 += 10) ctx.fillText(s0 + ' s', Math.min(xs(s0) - 8, W - pad.r - 26), H - 6);
      line(t, y, xs, ys, PRED, 1.4);
      if (hr.t) {
        if (hr.ref_bpm) { ctx.setLineDash([6, 4]); line(hr.t, hr.ref_bpm, xs, hs, REF, 1.6); ctx.setLineDash([]); }
        line(hr.t, hr.bpm || [], xs, hs, PRED, 2);
      }
      ctx.strokeStyle = '#8c8c8c'; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(xs(cursor), top.y0); ctx.lineTo(xs(cursor), bot.y0 + bot.h); ctx.stroke();
      let cur = '';
      if (hr.t && hr.bpm) {
        let k = 0; while (k < hr.t.length - 1 && hr.t[k + 1] <= cursor) k++;
        if (hr.t[k] <= cursor && hr.bpm[k] !== null) cur = ', heart rate ' + fmt(hr.bpm[k], 0) + ' bpm';
      }
      readout.textContent = 't = ' + fmt(cursor, 0) + ' s' + cur;
    }

    function tick(ts) {
      if (!box.isConnected) return;
      if (playing) {
        if (lastTs) cursor += (ts - lastTs) / 1000 * speed;
        if (cursor > T) cursor = 0;
        draw();
      }
      lastTs = ts;
      requestAnimationFrame(tick);
    }
    play.addEventListener('click', () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; });
    draw();
    requestAnimationFrame(tick);
    return box;
  }

  /* ---------------------------------------------------------------- prediction bars */

  function predBars(data) {
    const top = (data.top || []).slice(0, 3);
    const truth = data.true_label;
    const bars = el('div', { class: 'bars' });
    top.forEach((p, k) => {
      const cls = k === 0 ? (p.label === truth ? 'bar correct' : 'bar wrong') : 'bar';
      const fill = el('span', { class: 'fill', style: 'width:' + Math.max(0, Math.min(1, p.score)) * 100 + '%' });
      const track = el('span', { class: 'track' }, [fill]);
      bars.appendChild(el('div', { class: cls }, [el('span', { class: 'name', text: p.label, title: p.label }), track, el('span', { class: 'val', text: pct(p.score) })]));
    });
    return el('div', {}, [el('p', { class: 'bars-title', text: 'Top-3 class scores · performed: ' + (truth || '–') }), bars]);
  }

  window.RPPlayers = { el, posePlayer, vitalsPlayer, vitalsMetrics, predBars };
})();
