/* ============================================================
   太阳系仿真 · 3D 场景构建（下半段）
   行星网格 / 土星环 / 天王星薄环 / 小行星带 / 银河天球 / 轨道线
   ============================================================ */

(function () {
  const S = window.SS_SCENE;
  const TEX = S.TEX;
  let texLoader, onProgress;

  // 标准纹理行星：phong 材质 + 可选大气
  function buildPlanet(p) {
    const r = S.viewRadius(p);
    const group = new THREE.Group();      // 公转锚点（位置由 main 更新）
    const spin = new THREE.Group();       // 自转锚点
    group.add(spin);

    let mesh, moonPivot = null;
    if (p.id === 'earth') {
      // 地球用昼夜 shader
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r, 64, 64),
        S.earthMaterial()
      );
      spin.add(mesh);
      // 云层
      const clouds = new THREE.Mesh(
        new THREE.SphereGeometry(r * 1.012, 48, 48),
        new THREE.MeshPhongMaterial({
          map: texLoader.load(TEX + '2k_earth_clouds.jpg', onProgress),
          transparent: true, opacity: 0.55, depthWrite: false,
        })
      );
      spin.add(clouds);
      mesh.userData.clouds = clouds;
      // 大气辉光
      spin.add(S.atmosphere(r, 0x6ab7ff, 1.03));

      // 月球：独立公转 pivot（不随地球自转/轴倾，挂在 group 上）
      moonPivot = new THREE.Group();
      const moonR = r * 0.27;                 // 月球约为地球的 0.273
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(moonR, 32, 32),
        new THREE.MeshPhongMaterial({
          map: texLoader.load(TEX + '2k_moon.jpg', onProgress), shininess: 2,
        })
      );
      moon.position.set(r * 2.6, 0, 0);       // 夸张轨道半径，便于看清
      moonPivot.add(moon);
      moonPivot.rotation.x = 5.14 * Math.PI / 180;  // 白道相对黄道 5.14°
      group.add(moonPivot);
    } else {
      const mat = new THREE.MeshPhongMaterial({
        map: texLoader.load(TEX + p.texture, onProgress),
        shininess: p.id === 'sun' ? 0 : 8,
      });
      // 气态巨行星给一点自发光，暗部不死黑
      if (['jupiter', 'saturn', 'uranus', 'neptune'].includes(p.id)) {
        mat.emissive = new THREE.Color(p.color);
        mat.emissiveIntensity = 0.05;
      }
      mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 64), mat);
      spin.add(mesh);
      // 金星厚大气辉光
      if (p.id === 'venus') spin.add(S.atmosphere(r, 0xffd9a0, 1.04));
    }

    // 轴倾角（绕 z 轴倾斜自转轴）
    spin.rotation.z = (p.axialTilt || 0) * Math.PI / 180;

    // 土星环
    if (p.ring === true) spin.add(buildSaturnRing(r));
    // 天王星薄环（竖直，因为它躺着转）
    if (p.ring === 'thin') {
      const ring = buildThinRing(r * 1.6, r * 1.9, 0x88aabb);
      spin.add(ring);
    }

    group.userData = { planet: p, mesh: mesh, spin: spin, radius: r, moonPivot: moonPivot };
    return group;
  }

  // 土星环：环面几何 + alpha 贴图，重映射 UV 让纹理沿半径分布
  function buildSaturnRing(planetR) {
    const inner = planetR * 1.25, outer = planetR * 2.3;
    const geo = new THREE.RingGeometry(inner, outer, 128, 1);
    // 重写 UV：u 沿半径方向(0→1)，让条带纹理正确贴
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const v3 = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v3.fromBufferAttribute(pos, i);
      const radius = v3.length();
      const u = (radius - inner) / (outer - inner);
      uv.setXY(i, u, 1);
    }
    const tex = texLoader.load(TEX + '2k_saturn_ring_alpha.png', onProgress);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, alphaMap: tex, transparent: true,
      side: THREE.DoubleSide, opacity: 0.95, depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = Math.PI / 2;        // 放平到赤道面
    return ring;
  }

  // 天王星等的程序化薄环
  function buildThinRing(inner, outer, color) {
    const geo = new THREE.RingGeometry(inner, outer, 96, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: color, transparent: true, opacity: 0.35,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = Math.PI / 2;
    return ring;
  }

  // 小行星带：InstancedMesh，2.1–3.3 AU 之间随机散布
  function buildAsteroidBelt(count) {
    const SCENE_AU = S.SCENE_AU;
    const geo = new THREE.DodecahedronGeometry(0.18, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x8a7d6b, roughness: 0.95, metalness: 0.0,
      emissive: 0x2a2018, emissiveIntensity: 0.3,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    // 用确定性伪随机（避免每次刷新跳变）
    let seed = 1337;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < count; i++) {
      const au = 2.1 + rnd() * 1.2;
      const ang = rnd() * Math.PI * 2;
      const rad = au * SCENE_AU;
      const yJ = (rnd() - 0.5) * 0.12 * SCENE_AU;   // 轻微厚度
      dummy.position.set(Math.cos(ang) * rad, yJ, Math.sin(ang) * rad);
      const s = 0.4 + rnd() * 1.6;
      dummy.scale.set(s, s, s);
      dummy.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.userData.isBelt = true;
    return mesh;
  }

  // 银河天球：真实全景贴图，线性过滤 + mipmap 避免采样块状感
  function configureSkyTexture(tex) {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = S.maxAnisotropy || 8;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
  }

  function buildMilkyWay() {
    const geo = new THREE.SphereGeometry(60000, 64, 64);
    const tex = texLoader.load(TEX + '8k_stars_milky_way.jpg', function (t) {
      configureSkyTexture(t);
      if (onProgress) onProgress(t);
    });
    configureSkyTexture(tex);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.rotation.x = 60 * Math.PI / 180;
    return sky;
  }

  // 轨道线：用解算出的一圈点画 LineLoop
  function buildOrbitLine(p, jd) {
    const SCENE_AU = S.SCENE_AU;
    const pts = window.SS_ORBIT.orbitCurve(p, jd, 360);
    const arr = new Float32Array(pts.length * 3);
    pts.forEach((pt, i) => {
      arr[i * 3] = pt.x * SCENE_AU;
      arr[i * 3 + 1] = pt.y * SCENE_AU;
      arr[i * 3 + 2] = pt.z * SCENE_AU;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.LineBasicMaterial({
      color: p.color, transparent: true, opacity: 0.35,
    });
    const line = new THREE.LineLoop(geo, mat);
    line.userData.planetId = p.id;
    return line;
  }

  // 把下半段函数挂到 SS_SCENE 上
  Object.assign(S, {
    buildPlanet, buildSaturnRing, buildAsteroidBelt,
    buildMilkyWay, buildOrbitLine,
    setLoader2: function (l, prog) { texLoader = l; onProgress = prog; },
  });
})();
