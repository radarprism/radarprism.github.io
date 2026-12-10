/* Fills the sample galleries and media slots from data/manifest.json.
   Add ?fixtures=1 to the URL to load the synthetic test data in dev/ instead. */
(function () {
  'use strict';
  const { el, posePlayer, vitalsPlayer, vitalsMetrics, predBars } = window.RPPlayers;

  const params = new URLSearchParams(location.search);
  const useFixtures = params.get('fixtures') === '1';
  const MANIFEST = useFixtures ? 'dev/manifest.fixtures.json' : 'data/manifest.json';

  async function getJSON(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(url + ': ' + r.status);
    return r.json();
  }

  function placeholder(text) {
    return el('div', { class: 'placeholder', text: text || 'Samples will appear here.' });
  }

  function video(src, poster, label) {
    const v = el('video', { src, controls: '', muted: '', loop: '', playsinline: '', preload: 'metadata', 'aria-label': label || '' });
    if (poster) v.setAttribute('poster', poster);
    v.muted = true;
    return v;
  }

  function badgeText(item) {
    return item.badge || (item.kind === 'failure' ? 'Failure case' : 'Typical');
  }

  function card(item, body) {
    const head = el('div', { class: 'head' }, [
      el('span', { class: 'title', text: item.title || item.id || '' }),
      item.kind ? el('span', { class: 'badge' + (item.kind === 'failure' ? ' failure' : ''), text: badgeText(item) }) : null,
    ]);
    const c = el('article', { class: 'sample' }, [head]);
    body.forEach(b => b && c.appendChild(b));
    if (item.caption) c.appendChild(el('p', { class: 'cap', text: item.caption }));
    return c;
  }

  async function renderItem(list, item) {
    const parts = [];
    try {
      if (list.startsWith('cubelearn')) {
        // The four-panel figure is wide; a click opens it at full size.
        if (item.image) parts.push(el('a', { href: item.image, target: '_blank', rel: 'noopener', title: 'Open full size' }, [
          el('img', { src: item.image, alt: item.alt || item.title || '', loading: 'lazy', class: 'white' })]));
        if (item.pred) parts.push(predBars(await getJSON(item.pred)));
        item = Object.assign({}, item, { caption: '' });
      } else if (list === 'hupr' || list === 'ours_pose') {
        if (item.kpts) parts.push(posePlayer(await getJSON(item.kpts)));
        if (item.video) parts.push(video(item.video, item.poster, item.title));
      } else if (list === 'fourtu' || list === 'ours_vitals') {
        if (item.image) {
          // Paper-style figure on the left, estimates against the reference on the right.
          const side = el('div', { class: 'side' });
          if (item.vitals) side.appendChild(vitalsMetrics(await getJSON(item.vitals)));
          if (item.caption) side.appendChild(el('p', { class: 'cap', text: item.caption }));
          parts.push(el('div', { class: 'split' }, [
            el('img', { src: item.image, alt: item.alt || item.title || '', loading: 'lazy', class: 'white' }), side]));
          item = Object.assign({}, item, { caption: '' });
        } else if (item.vitals) {
          parts.push(vitalsPlayer(await getJSON(item.vitals)));
        }
      } else if (list === 'ours_settings') {
        if (item.video) parts.push(video(item.video, item.poster, item.title));
      } else {
        if (item.image) parts.push(el('img', { src: item.image, alt: item.alt || item.title || '', loading: 'lazy', class: 'white' }));
        if (item.video) parts.push(video(item.video, item.poster, item.title));
      }
    } catch (e) {
      console.warn(e);
      parts.push(placeholder('Could not load this sample.'));
    }
    return card(item, parts);
  }

  // Vital-sign recordings: the figure of the selected recording on the left,
  // one card per recording with its estimates on the right; a card click selects it.
  async function renderSideSwitch(box, items) {
    const img = el('img', { class: 'white', alt: '' });
    const side = el('div', { class: 'vlist', role: 'tablist' });
    const cards = [];
    const select = k => {
      img.src = items[k].image; img.alt = items[k].alt || items[k].title || '';
      cards.forEach((c, j) => c.setAttribute('aria-selected', j === k ? 'true' : 'false'));
    };
    for (const [k, item] of items.entries()) {
      let metrics = null;
      try { if (item.vitals) metrics = vitalsMetrics(await getJSON(item.vitals)); } catch (e) { console.warn(e); }
      const c = el('button', { type: 'button', role: 'tab', class: 'vcard' }, [el('span', { class: 'vtitle', text: item.title || item.id }), metrics]);
      c.addEventListener('click', () => select(k));
      side.appendChild(c); cards.push(c);
    }
    const desc = box.getAttribute('data-desc');
    if (desc) side.appendChild(el('p', { class: 'note', text: desc }));
    box.appendChild(el('div', { class: 'vswitch' }, [el('div', { class: 'vfig' }, [img]), side]));
    select(0);
  }

  async function renderLists(manifest) {
    for (const box of document.querySelectorAll('[data-list]')) {
      const name = box.getAttribute('data-list');
      const items = (manifest.lists && manifest.lists[name]) || [];
      box.textContent = '';
      if (!items.length) { box.appendChild(placeholder()); continue; }
      if (box.getAttribute('data-switch') === 'side') { await renderSideSwitch(box, items); continue; }
      if (!box.hasAttribute('data-switch')) {
        for (const item of items) box.appendChild(await renderItem(name, item));
        continue;
      }
      // One sample at a time, chosen with a row of buttons.
      const bar = el('div', { class: 'tab-buttons small', role: 'tablist' });
      box.appendChild(bar);
      let typical = 0;
      const cards = [];
      for (const [k, item] of items.entries()) {
        const label = item.tab || (item.kind === 'failure' ? badgeText(item) : 'Sample ' + (++typical));
        const b = el('button', { type: 'button', role: 'tab', 'aria-selected': k === 0 ? 'true' : 'false', text: label });
        if (item.kind === 'failure') b.classList.add('failure');
        const c = await renderItem(name, item);
        if (k) c.hidden = true;
        bar.appendChild(b); box.appendChild(c); cards.push(c);
        b.addEventListener('click', () => {
          cards.forEach((x, j) => {
            x.hidden = j !== k;
            bar.children[j].setAttribute('aria-selected', j === k ? 'true' : 'false');
            if (j !== k) x.querySelectorAll('video').forEach(v => v.pause());
          });
        });
      }
    }
  }

  document.querySelectorAll('[data-tabs]').forEach(tabs => {
    const buttons = tabs.querySelectorAll(':scope > .tab-buttons > button');
    buttons.forEach(b => b.addEventListener('click', () => {
      buttons.forEach(x => {
        const on = x === b;
        x.setAttribute('aria-selected', on ? 'true' : 'false');
        document.getElementById(x.dataset.tab).hidden = !on;
      });
    }));
  });

  function renderSlots(manifest) {
    for (const slot of document.querySelectorAll('[data-slot]')) {
      const s = (manifest.slots && manifest.slots[slot.getAttribute('data-slot')]) || null;
      slot.textContent = '';
      if (s && s.video) {
        slot.appendChild(video(s.video, s.poster, s.label));
      } else if (slot.dataset.fallback) {
        slot.appendChild(el('img', { src: slot.dataset.fallback, alt: slot.dataset.fallbackAlt || '' }));
        const cap = slot.parentElement.querySelector('.caption');
        if (cap) cap.textContent = slot.dataset.fallbackAlt || '';
      } else {
        slot.appendChild(placeholder('Video will appear here.'));
      }
    }
  }

  function renderPoseSequences(sequences) {
    document.querySelectorAll('[data-pose-sample]').forEach(figure => {
      const frames = sequences[figure.dataset.poseSample];
      if (!frames || frames.length < 2) return;

      const image = figure.querySelector('img');
      const poseLabel = figure.getAttribute('aria-label');
      const play = el('button', { type: 'button', text: 'Play', 'aria-label': 'Play ' + poseLabel });
      const controls = el('div', { class: 'controls' }, [play]);
      let index = 0;
      let timer = null;

      function advance() {
        const next = (index + 1) % frames.length;
        const interval = next === 0
          ? frames[index].time - frames[index - 1].time
          : frames[next].time - frames[index].time;
        timer = setTimeout(() => {
          index = next;
          image.src = frames[index].src;
          advance();
        }, Math.round(interval * 1000));
      }

      play.addEventListener('click', () => {
        if (timer === null) {
          advance();
        } else {
          clearTimeout(timer);
          timer = null;
        }
        const action = timer === null ? 'Play' : 'Pause';
        play.textContent = action;
        play.setAttribute('aria-label', action + ' ' + poseLabel);
      });

      figure.insertBefore(controls, figure.querySelector('figcaption'));
    });
  }

  function setLinks(manifest) {
    const links = manifest.links || {};
    [['btn-paper', links.paper, 'Paper'], ['btn-code', links.code, 'Code']].forEach(([id, href, label]) => {
      const a = document.getElementById(id);
      if (a && href) { a.href = href; a.textContent = label; a.classList.remove('disabled'); a.removeAttribute('aria-disabled'); }
    });
  }

  document.querySelectorAll('[data-copy]').forEach(b => {
    b.addEventListener('click', async () => {
      const text = document.getElementById(b.getAttribute('data-copy')).textContent;
      try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (e) { b.textContent = 'Select and copy'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    });
  });

  if (useFixtures) document.getElementById('fixture-banner').hidden = false;

  getJSON(MANIFEST)
    .then(m => { setLinks(m); renderSlots(m); renderPoseSequences(m.pose_frames || {}); return renderLists(m); })
    .catch(e => { console.warn('manifest:', e); renderSlots({}); renderLists({}); });
})();
