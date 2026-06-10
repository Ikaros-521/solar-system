/* ============================================================
   太阳系仿真 · 3D 场景构建
   依赖：THREE (r128) + SS_PLANETS + SS_ORBIT
   职责：建场景 / 灯光 / 太阳 / 行星(含纹理 shader) / 轨道线 /
        小行星带 / 银河天球 / 标签锚点
   ============================================================ */

window.SS_SCENE = (function () {
  const { AU_KM, DEG } = window.SS_CONST;
  const TEX = 'textures/';

  // —— 单位换算 ——
  // 距离：1 AU = SCENE_AU 个 three 单位。
  // 行星半径不能按真实比例（否则比像素还小），用对数夸张映射；
  // 切到"真实比例"时另用一套系数（main.js 里平滑插值）。
  const SCENE_AU = 100;            // 1 AU = 100 单位
  const SUN_VIEW_RADIUS = 12;      // 太阳观赏半径

  // 行星观赏半径（夸张但相互比例合理，便于辨识）
  const VIEW_RADIUS = {
    mercury: 1.6, venus: 2.6, earth: 2.8, mars: 2.0,
    jupiter: 7.0, saturn: 6.2, uranus: 4.2, neptune: 4.0, pluto: 1.2,
  };
  // 真实比例下的半径（以太阳真实半径 696340km 映射到 SUN_VIEW_RADIUS）
  const KM_PER_UNIT = 696340 / SUN_VIEW_RADIUS;

  let texLoader, onProgress, maxAnisotropy = 8;

  function configureSurfaceTexture(tex) {
    if (!tex) return tex;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = maxAnisotropy;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function realRadius(p) { return p.radiusKm / KM_PER_UNIT; }
  function viewRadius(p) { return VIEW_RADIUS[p.id] || 2; }

  // —— 太阳：核心球 + 多层辉光 sprite ——
  function buildSun(scene) {
    const g = new THREE.SphereGeometry(SUN_VIEW_RADIUS, 128, 128);
    const m = new THREE.MeshBasicMaterial({
      map: configureSurfaceTexture(texLoader.load(TEX + '2k_sun.jpg', onProgress)),
    });
    const sun = new THREE.Mesh(g, m);
    sun.name = 'sun';
    scene.add(sun);

    // 程序化径向辉光贴在 sprite 上，叠加混合做出大气光晕
    function glowTex(inner, outer, stops) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const ctx = c.getContext('2d');
      const grd = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      stops.forEach(s => grd.addColorStop(s[0], s[1]));
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(c);
      return t;
    }
    const halo = glowTex(0, 1, [
      [0.0, 'rgba(255,240,200,0.95)'],
      [0.25, 'rgba(255,180,80,0.55)'],
      [0.5, 'rgba(255,120,40,0.20)'],
      [1.0, 'rgba(255,90,20,0)'],
    ]);
    const spriteMat = new THREE.SpriteMaterial({
      map: halo, blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false,
    });
    const glow = new THREE.Sprite(spriteMat);
    glow.scale.set(SUN_VIEW_RADIUS * 8, SUN_VIEW_RADIUS * 8, 1);
    sun.add(glow);

    // 第二层更大更淡的光晕
    const glow2 = new THREE.Sprite(spriteMat.clone());
    glow2.material.opacity = 0.4;
    glow2.scale.set(SUN_VIEW_RADIUS * 16, SUN_VIEW_RADIUS * 16, 1);
    sun.add(glow2);

    // 太阳点光源（照亮行星）
    const light = new THREE.PointLight(0xfff4e0, 3, 0, 0.0);
    sun.add(light);
    return sun;
  }

  // —— 地球昼夜 shader：白天用日图、夜面用夜景灯光图 ——
  function earthMaterial() {
    const day = configureSurfaceTexture(texLoader.load(TEX + '2k_earth_daymap.jpg', onProgress));
    const night = configureSurfaceTexture(texLoader.load(TEX + '2k_earth_nightmap.jpg', onProgress));
    return new THREE.ShaderMaterial({
      uniforms: {
        dayTex: { value: day },
        nightTex: { value: night },
        sunDir: { value: new THREE.Vector3(1, 0, 0) },
      },
      vertexShader: `
        varying vec2 vUv; varying vec3 vNormal;
        void main(){
          vUv = uv;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        }`,
      fragmentShader: `
        uniform sampler2D dayTex; uniform sampler2D nightTex;
        uniform vec3 sunDir; varying vec2 vUv; varying vec3 vNormal;
        void main(){
          float d = dot(normalize(vNormal), normalize(sunDir));
          float t = smoothstep(-0.15, 0.25, d);   // 晨昏线柔化
          vec3 day = texture2D(dayTex, vUv).rgb;
          vec3 night = texture2D(nightTex, vUv).rgb * 1.4;
          gl_FragColor = vec4(mix(night, day, t), 1.0);
        }`,
    });
  }

  // —— 大气辉光：背面 additive 球壳，做出边缘光 ——
  function atmosphere(radius, color, scale) {
    const g = new THREE.SphereGeometry(radius * (scale || 1.025), 48, 48);
    const m = new THREE.ShaderMaterial({
      uniforms: { glowColor: { value: new THREE.Color(color) } },
      vertexShader: `
        varying float vI;
        void main(){
          vec3 n = normalize(mat3(modelMatrix)*normal);
          vec3 v = normalize(cameraPosition - (modelMatrix*vec4(position,1.0)).xyz);
          vI = pow(1.0 - abs(dot(n, v)), 2.5);
          gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }`,
      fragmentShader: `
        uniform vec3 glowColor; varying float vI;
        void main(){ gl_FragColor = vec4(glowColor, vI*0.9); }`,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide, transparent: true, depthWrite: false,
    });
    return new THREE.Mesh(g, m);
  }

  window.SS_SCENE_API = null; // 占位，后半段在 scene2.js 补全
  return {
    SCENE_AU, SUN_VIEW_RADIUS, VIEW_RADIUS, TEX,
    realRadius, viewRadius, buildSun, earthMaterial, atmosphere, configureSurfaceTexture,
    setLoader: function (l, p) { texLoader = l; onProgress = p; },
    setMaxAnisotropy: function (n) { maxAnisotropy = n; },
  };
})();
