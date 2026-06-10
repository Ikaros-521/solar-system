/* ============================================================
   太阳系仿真 · UI 层
   信息卡 / 时间控制 / 行星标签投影 / 控制面板事件
   ============================================================ */

window.SS_UI = (function () {
  const FACTS = window.SS_FACTS;
  let sim, focusPlanet, focusSun;
  let labelLayer, labels = {};

  function init(_sim, _focusPlanet, _focusSun) {
    sim = _sim; focusPlanet = _focusPlanet; focusSun = _focusSun;
    buildPlanetNav();
    buildLabels();
    bindControls();
    buildMusicPlayer();
    updateDateReadout();
  }

  // 顶部行星快捷导航
  function buildPlanetNav() {
    const nav = document.getElementById('planet-nav');
    if (!nav) return;
    const items = [{ id: 'sun', name: '太阳' }].concat(
      window.SS_PLANETS.map(p => ({ id: p.id, name: p.name })));
    items.forEach(it => {
      const b = document.createElement('button');
      b.className = 'nav-chip';
      b.textContent = it.name;
      b.dataset.id = it.id;
      b.onclick = () => { it.id === 'sun' ? focusSun() : focusPlanet(it.id); };
      nav.appendChild(b);
    });
  }

  // 行星 3D 标签（HTML 叠加层，每帧投影定位）
  function buildLabels() {
    labelLayer = document.getElementById('labels');
    if (!labelLayer) return;
    const all = [{ id: 'sun', name: '太阳' }].concat(
      window.SS_PLANETS.map(p => ({ id: p.id, name: p.name })));
    all.forEach(it => {
      const el = document.createElement('div');
      el.className = 'planet-label';
      el.textContent = it.name;
      el.onclick = () => { it.id === 'sun' ? focusSun() : focusPlanet(it.id); };
      labelLayer.appendChild(el);
      labels[it.id] = el;
    });
  }

  // 信息卡
  function showInfo(p) { renderCard(FACTS[p.id], p.id); }
  function showSunInfo() { renderCard(FACTS.sun, 'sun'); }

  // 进入特写动画
  function cine(id) {
    if (window.SS_MAIN) window.SS_MAIN.cinematicPlanet(id);
    hideInfo();   // 收起信息卡，让壁纸感更干净
  }

  function renderCard(f, id) {
    const card = document.getElementById('info-card');
    if (!card || !f) return;
    let rows = f.rows.map(r =>
      `<div class="row"><span class="k">${r[0]}</span><span class="v">${r[1]}</span></div>`
    ).join('');
    // 太阳没有特写按钮（它在原点，特写意义不大），行星才有
    const cineBtn = (id && id !== 'sun')
      ? `<button class="card-cine" onclick="SS_UI.cine('${id}')">✦ 特写动画</button>` : '';
    card.innerHTML = `
      <button class="card-close" onclick="SS_UI.hideInfo()">×</button>
      <div class="card-type">${f.type}</div>
      <h2 class="card-name">${f.name}<span class="card-en">${f.en}</span></h2>
      <div class="card-rows">${rows}</div>
      <p class="card-note">${f.note}</p>
      ${cineBtn}`;
    card.classList.add('show');
  }
  function hideInfo() {
    const card = document.getElementById('info-card');
    if (card) card.classList.remove('show');
    sim.selected = null;
    if (window.SS_CAMCTRL) window.SS_CAMCTRL.freeFly();
    // 取消轨道高亮
    if (window.SS_MAIN) { /* 高亮由 main 管理，freeFly 后下一帧自然恢复 */ }
  }

  // 控制面板
  function bindControls() {
    const speed = document.getElementById('speed-slider');
    const speedVal = document.getElementById('speed-val');
    // 对数滑杆：-100..100 → 速度（模拟天/秒），约 0.0001 ~ 20000
    function sliderToSpeed(v) {
      if (Math.abs(v) < 2) return 0;
      const sign = v < 0 ? -1 : 1;
      const mag = Math.pow(10, (Math.abs(v) - 2) / 98 * 8.3 - 4);
      return sign * mag;
    }
    function fmtSpeed(s) {
      if (!s) return '暂停';
      const sign = s < 0 ? '−' : '';
      const a = Math.abs(s);
      if (a < 1 / 86400) return sign + (a * 86400).toFixed(1) + ' 秒/秒';
      if (a < 1 / 1440) return sign + (a * 1440).toFixed(1) + ' 分/秒';
      if (a < 1 / 24) return sign + (a * 24).toFixed(1) + ' 小时/秒';
      if (a < 90) {
        const dec = a < 0.01 ? 3 : a < 1 ? 2 : 1;
        return sign + a.toFixed(dec) + ' 天/秒';
      }
      if (a < 365) return sign + a.toFixed(0) + ' 天/秒';
      return sign + (a / 365).toFixed(1) + ' 年/秒';
    }
    if (speed) {
      speed.oninput = () => {
        sim.daysPerSecond = sliderToSpeed(+speed.value);
        if (speedVal) speedVal.textContent = fmtSpeed(sim.daysPerSecond);
      };
      sim.daysPerSecond = sliderToSpeed(+speed.value);
      if (speedVal) speedVal.textContent = fmtSpeed(sim.daysPerSecond);
    }

    const pause = document.getElementById('btn-pause');
    if (pause) pause.onclick = () => {
      sim.paused = !sim.paused;
      pause.textContent = sim.paused ? '▶ 继续' : '⏸ 暂停';
      pause.classList.toggle('active', sim.paused);
    };

    const today = document.getElementById('btn-today');
    if (today) today.onclick = () => { sim.date = new Date(); };

    const orbits = document.getElementById('btn-orbits');
    if (orbits) orbits.onclick = () => {
      sim.showOrbits = !sim.showOrbits;
      orbits.classList.toggle('active', sim.showOrbits);
    };

    const labelsBtn = document.getElementById('btn-labels');
    if (labelsBtn) labelsBtn.onclick = () => {
      sim.showLabels = !sim.showLabels;
      labelsBtn.classList.toggle('active', sim.showLabels);
    };

    const scale = document.getElementById('btn-scale');
    if (scale) scale.onclick = () => {
      sim.realScaleTarget = sim.realScaleTarget > 0.5 ? 0 : 1;
      scale.classList.toggle('active', sim.realScaleTarget > 0.5);
      scale.textContent = sim.realScaleTarget > 0.5 ? '真实比例 · 开' : '真实比例 · 关';
    };

    const cruise = document.getElementById('btn-cruise');
    if (cruise) cruise.onclick = () => {
      sim.cruise = !sim.cruise;
      cruise.classList.toggle('active', sim.cruise);
      cruise.textContent = sim.cruise ? '巡航中…' : '✦ 自动巡航';
      if (sim.cruise) sim.cruiseTimer = 5.5;
    };

    // 折叠/展开控制面板（移动端）
    const toggle = document.getElementById('panel-toggle');
    const panel = document.getElementById('control-panel');
    if (toggle && panel) toggle.onclick = () => panel.classList.toggle('collapsed');
  }

  // 日期显示
  function updateDateReadout() {
    const el = document.getElementById('date-readout');
    if (!el || !sim) return;
    const d = sim.date;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    el.textContent = `${y} 年 ${m} 月 ${day} 日`;
  }

  // 每帧：投影标签 + 刷新日期
  let frameCount = 0;
  const _v = new THREE.Vector3();
  function frame(sim, planetGroups, sun, camera, renderer) {
    if (frameCount++ % 3 === 0) updateDateReadout();

    if (!labelLayer) return;
    const w = renderer.domElement.clientWidth;
    const h = renderer.domElement.clientHeight;
    const showAll = sim.showLabels;

    // 太阳
    projectLabel('sun', sun, camera, w, h, showAll);
    Object.entries(planetGroups).forEach(([id, g]) => {
      projectLabel(id, g, camera, w, h, showAll);
    });
  }

  function projectLabel(id, obj, camera, w, h, showAll) {
    const el = labels[id];
    if (!el) return;
    if (!showAll && sim.selected !== id) { el.style.display = 'none'; return; }
    obj.getWorldPosition(_v);
    const dist = camera.position.distanceTo(_v);
    _v.project(camera);
    const behind = _v.z > 1;
    if (behind) { el.style.display = 'none'; return; }
    const x = (_v.x * 0.5 + 0.5) * w;
    const y = (-_v.y * 0.5 + 0.5) * h;
    el.style.display = 'block';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.classList.toggle('selected', sim.selected === id);
    // 远处淡出
    el.style.opacity = Math.max(0.25, Math.min(1, 4000 / dist));
  }

  // —— 音乐播放器 ——
  function buildMusicPlayer() {
    const M = window.SS_MUSIC;
    if (!M) return;
    const input = document.getElementById('music-input');
    const btn = document.getElementById('music-search-btn');
    const resultsEl = document.getElementById('music-results');
    const panel = document.getElementById('music-panel');
    const toggleP = document.getElementById('music-toggle-panel');

    function doSearch() {
      const term = input.value.trim();
      if (!term) return;
      resultsEl.innerHTML = '<div class="music-loading">搜索中…</div>';
      M.search(term).then(list => {
        if (!list.length) { resultsEl.innerHTML = '<div class="music-loading">没找到可播放的曲目，换个关键词试试</div>'; return; }
        resultsEl.innerHTML = '';
        list.forEach(t => {
          const row = document.createElement('div');
          row.className = 'music-item';
          row.innerHTML =
            `<div class="mi-art" style="background-image:url('${t.art}')"></div>` +
            `<div class="mi-meta"><div class="mi-title">${esc(t.title)}</div>` +
            `<div class="mi-artist">${esc(t.artist)}</div></div>`;
          row.onclick = () => M.playTrack(t);
          resultsEl.appendChild(row);
        });
      }).catch(e => {
        resultsEl.innerHTML = '<div class="music-loading">搜索失败：' + esc(e.message) +
          '（可能是网络/CORS 限制，需联网）</div>';
      });
    }
    btn.onclick = doSearch;
    input.onkeydown = (e) => { if (e.key === 'Enter') doSearch(); };

    document.getElementById('now-toggle').onclick = () => M.toggle();
    document.getElementById('now-progress').parentElement.onclick = (e) => {
      const bar = e.currentTarget;
      const frac = (e.clientX - bar.getBoundingClientRect().left) / bar.offsetWidth;
      M.seek(Math.max(0, Math.min(1, frac)));
    };
    if (toggleP && panel) toggleP.onclick = () => panel.classList.toggle('collapsed');

    // 播放状态 → 刷新 now-playing 条
    M.setOnState(() => {
      const s = M.getState();
      const art = document.getElementById('now-art');
      const title = document.getElementById('now-title');
      const artist = document.getElementById('now-artist');
      const prog = document.getElementById('now-progress');
      const tog = document.getElementById('now-toggle');
      if (s.current) {
        art.style.backgroundImage = `url('${s.current.art}')`;
        title.textContent = s.current.title;
        artist.textContent = s.current.artist;
        prog.style.width = (s.time / s.duration * 100).toFixed(1) + '%';
        tog.textContent = s.playing ? '❚❚' : '▶';
        panel.classList.toggle('playing', s.playing);
      }
    });
  }

  function esc(str) {
    return String(str).replace(/[&<>"']/g, c =>
      ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  return { init, showInfo, showSunInfo, hideInfo, cine, frame };
})();