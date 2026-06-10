/* ============================================================
   太阳系仿真 · 主程序
   职责：初始化渲染器/场景 → 加载纹理(带进度) → 建天体 →
        每帧推进时间、更新位置、刷新相机与 UI
   ============================================================ */

(function () {
  const { J2000 } = window.SS_CONST;
  const S = window.SS_SCENE;
  const ORBIT = window.SS_ORBIT;
  const PLANETS = window.SS_PLANETS;

  // —— 运行时状态 ——
  const sim = {
    date: new Date(),            // 当前模拟日期
    daysPerSecond: 3,            // 时间流速（模拟天/真实秒），可正可负；由滑杆覆盖
    paused: false,
    realScale: 0,                // 0=观赏比例 1=真实比例（平滑插值目标）
    realScaleTarget: 0,
    showOrbits: true,
    showLabels: true,
    cruise: false,               // 自动巡航
    cruiseIdx: 0,
    cruiseTimer: 0,
    selected: null,              // 选中的行星 id
  };
  window.SS_SIM = sim;

  let renderer, scene, camera, camCtrl;
  let sun, planetGroups = {}, orbitLines = {}, belt, milkyway;
  let raycaster, pointer = new THREE.Vector2();

  // —— 加载进度 ——
  let texTotal = 0, texDone = 0;
  function bumpTotal() { texTotal++; }
  function onTexLoad() {
    texDone++;
    const pct = texTotal ? Math.round(texDone / texTotal * 100) : 100;
    const bar = document.getElementById('load-bar');
    const txt = document.getElementById('load-pct');
    if (bar) bar.style.width = pct + '%';
    if (txt) txt.textContent = pct + '%';
    if (texDone >= texTotal) finishLoading();
  }
  let loaded = false;
  function finishLoading() {
    if (loaded) return; loaded = true;
    setTimeout(() => {
      const sc = document.getElementById('loading');
      if (sc) { sc.style.opacity = '0';
        setTimeout(() => sc.style.display = 'none', 800); }
    }, 300);
  }

  function init() {
    const canvas = document.getElementById('scene');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200000);

    // 纹理加载器（包裹进度回调）
    const manager = new THREE.LoadingManager();
    const texLoader = new THREE.TextureLoader(manager);
    S.setLoader(texLoader, null);
    S.setLoader2(texLoader, null);
    S.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

    // file:// 下用内嵌 base64；http(s) 直接读 textures/ 原图（2K，放大更清晰）
    const useEmbeddedTex = location.protocol === 'file:';
    const origLoad = texLoader.load.bind(texLoader);
    texLoader.load = function (url, onLoad) {
      bumpTotal();
      const key = url.replace(/^textures\//, '');
      let src = url;
      if (useEmbeddedTex && window.SS_TEX && window.SS_TEX[key]) {
        src = window.SS_TEX[key];
      }
      return origLoad(src, (t) => {
        S.configureSurfaceTexture(t);
        onTexLoad();
        if (onLoad) onLoad(t);
      }, undefined, () => { onTexLoad(); });
    };
    scene.add(new THREE.AmbientLight(0x404048, 0.35));

    // 天体
    milkyway = S.buildMilkyWay(); scene.add(milkyway);
    sun = S.buildSun(scene);
    belt = S.buildAsteroidBelt(2200); scene.add(belt);

    const jd = ORBIT.dateToJD(sim.date);
    PLANETS.forEach(p => {
      const g = S.buildPlanet(p);
      scene.add(g);
      planetGroups[p.id] = g;
      const line = S.buildOrbitLine(p, jd);
      scene.add(line);
      orbitLines[p.id] = line;
    });

    // 相机控制
    camCtrl = window.SS_CAMERA(camera, canvas);
    window.SS_CAMCTRL = camCtrl;

    // 流星系统（音乐播放时喷发）
    if (window.SS_METEORS) window.SS_METEORS.init(scene, camera);

    // 拾取
    raycaster = new THREE.Raycaster();
    canvas.addEventListener('click', onClick);

    addEventListener('resize', onResize);

    // UI 初始化（ui.js）
    if (window.SS_UI) window.SS_UI.init(sim, focusPlanet, focusSun);

    animate();
  }

  function onResize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }

  // 点击拾取行星
  function onClick(e) {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    // 收集所有行星 mesh
    const meshes = [];
    Object.values(planetGroups).forEach(g => meshes.push(g.userData.mesh));
    meshes.push(sun);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length) {
      const obj = hits[0].object;
      if (obj === sun) { focusSun(); return; }
      const id = obj.parent.parent.userData.planet.id;
      focusPlanet(id);
    }
  }

  function focusPlanet(id) {
    const g = planetGroups[id];
    if (!g) return;
    sim.selected = id;
    sim.cruise = false;
    camCtrl.focusOn(g, g.userData.radius);
    if (window.SS_UI) window.SS_UI.showInfo(g.userData.planet);
    highlightOrbit(id);
  }
  function focusSun() {
    sim.selected = 'sun';
    sim.cruise = false;
    camCtrl.focusSun();
    if (window.SS_UI) window.SS_UI.showSunInfo();
    highlightOrbit(null);
  }

  // 特写动画：进入电影感缓降+环绕，并隐藏轨道线/标签做干净壁纸
  function cinematicPlanet(id) {
    const g = planetGroups[id];
    if (!g) return;
    sim.selected = id;
    sim.cruise = false;
    sim.cinematicMode = true;
    camCtrl.startCinematic(g, g.userData.radius);
    highlightOrbit(id);
  }
  function highlightOrbit(id) {
    Object.entries(orbitLines).forEach(([k, line]) => {
      line.material.opacity = (id === null) ? 0.35 : (k === id ? 0.85 : 0.12);
    });
  }

  // —— 主循环 ——
  let last = performance.now();
  function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    // 推进模拟时间
    if (!sim.paused) {
      const deltaDays = sim.daysPerSecond * dt;
      sim.date = new Date(sim.date.getTime() + deltaDays * 86400000);
    }
    const jd = ORBIT.dateToJD(sim.date);

    // 比例插值
    sim.realScale += (sim.realScaleTarget - sim.realScale) * 0.06;

    updateBodies(jd, dt);
    handleCruise(dt);
    camCtrl.update(dt);

    // 流星：仅在音乐播放时喷发
    if (window.SS_METEORS) window.SS_METEORS.update(dt, !!window.SS_MUSIC_PLAYING);

    if (window.SS_UI) window.SS_UI.frame(sim, planetGroups, sun, camera, renderer);

    renderer.render(scene, camera);
  }

  function updateBodies(jd, dt) {
    const SCENE_AU = S.SCENE_AU;
    // 行星位置 + 自转
    PLANETS.forEach(p => {
      const g = planetGroups[p.id];
      const pos = ORBIT.planetPosition(p, jd);
      g.position.set(pos.x * SCENE_AU, pos.y * SCENE_AU, pos.z * SCENE_AU);

      // 行星半径按 realScale 在观赏/真实之间插值
      const rv = S.viewRadius(p), rr = S.realRadius(p);
      const r = rv + (rr - rv) * sim.realScale;
      g.scale.setScalar(r / rv);

      // 自转
      const spin = g.userData.spin;
      const dir = p.rotationHours < 0 ? -1 : 1;
      const spd = (2 * Math.PI) / (Math.abs(p.rotationHours) / 24); // 弧度/模拟天
      spin.rotation.y += dir * spd * sim.daysPerSecond * dt * (sim.paused ? 0 : 1);

      // 地球昼夜 shader 的太阳方向：地表指向太阳 = normalize(-行星位置)
      // （太阳在原点，g.position 是日心坐标，所以指向太阳就是其反向）
      if (p.id === 'earth') {
        const mat = g.userData.mesh.material;
        if (mat.uniforms) {
          mat.uniforms.sunDir.value.copy(g.position).multiplyScalar(-1).normalize();
        }
        const clouds = g.userData.mesh.userData.clouds;
        if (clouds && !sim.paused) clouds.rotation.y += 0.02 * sim.daysPerSecond * dt;
      }

      // 月球公转（约 27.3 天一圈）
      if (g.userData.moonPivot && !sim.paused) {
        const moonSpd = (2 * Math.PI) / 27.32;   // 弧度/模拟天
        g.userData.moonPivot.rotation.y += moonSpd * sim.daysPerSecond * dt;
      }
    });

    // 太阳自转
    if (!sim.paused) sun.rotation.y += 0.1 * sim.daysPerSecond * dt / 25;

    // 轨道线/小行星带显隐
    Object.values(orbitLines).forEach(l => l.visible = sim.showOrbits);
    belt.visible = sim.realScale < 0.5;   // 真实比例下小行星太分散，隐藏
  }

  // 自动巡航：依次飞向各行星
  function handleCruise(dt) {
    if (!sim.cruise) return;
    sim.cruiseTimer += dt;
    if (sim.cruiseTimer > 6) {
      sim.cruiseTimer = 0;
      sim.cruiseIdx = (sim.cruiseIdx + 1) % PLANETS.length;
      const p = PLANETS[sim.cruiseIdx];
      const g = planetGroups[p.id];
      camCtrl.focusOn(g, g.userData.radius);
      if (window.SS_UI) window.SS_UI.showInfo(p);
      highlightOrbit(p.id);
    }
    // 巡航时缓慢环绕
    camCtrl.nudgeTheta(0.0015);
  }

  window.SS_MAIN = { focusPlanet, focusSun, cinematicPlanet, groups: planetGroups,
    startCruise: () => { sim.cruise = true; sim.cruiseTimer = 5.5; },
    stopCruise: () => { sim.cruise = false; } };

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
  else init();
})();
