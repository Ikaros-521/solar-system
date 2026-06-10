/* ============================================================
   太阳系仿真 · 流星系统
   音乐播放时触发：在相机前方视野内随机生成流星，
   带渐变拖尾的 billboard quad，对角飞掠 + 淡入淡出。
   init(scene, camera) → update(dt, active)
   ============================================================ */

window.SS_METEORS = (function () {
  let scene, camera;
  const meteors = [];
  let trailTex = null;
  let spawnAcc = 0;

  // 程序化拖尾贴图：一端亮白渐隐到透明（沿 x 方向）
  function makeTrailTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 16;
    const ctx = c.getContext('2d');
    const grd = ctx.createLinearGradient(0, 0, 256, 0);
    grd.addColorStop(0.0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.55, 'rgba(180,205,255,0.35)');
    grd.addColorStop(0.88, 'rgba(225,240,255,0.95)');
    grd.addColorStop(1.0, 'rgba(255,255,255,1)');   // 头部最亮
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 256, 16);
    // 头部加一个柔光圆点
    const r = ctx.createRadialGradient(248, 8, 0, 248, 8, 10);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = r;
    ctx.fillRect(236, 0, 20, 16);
    const t = new THREE.CanvasTexture(c);
    return t;
  }

  function init(_scene, _camera) {
    scene = _scene; camera = _camera;
    trailTex = makeTrailTexture();
  }

  // 生成一颗流星：位置在相机前方一个随机平面上，
  // 用相机的右/上向量构造横扫方向，保证总在视野里飞。
  function spawn() {
    const len = 70 + Math.random() * 90;      // 拖尾长度
    const thick = 1.6 + Math.random() * 1.8;
    const geo = new THREE.PlaneGeometry(len, thick);
    const mat = new THREE.MeshBasicMaterial({
      map: trailTex, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
      depthTest: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 999;

    // 相机坐标系基向量
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();

    const dist = 600 + Math.random() * 700;    // 流星平面到相机的距离
    const center = new THREE.Vector3().copy(camera.position).addScaledVector(fwd, dist);

    // 起点偏左上，终点偏右下（对角线划过）
    const spanX = dist * 0.9, spanY = dist * 0.55;
    const sx = (Math.random() * 0.6 - 0.9);     // -0.9 ~ -0.3（左侧）
    const sy = (Math.random() * 0.5 + 0.3);     // 上方
    const start = new THREE.Vector3().copy(center)
      .addScaledVector(right, sx * spanX)
      .addScaledVector(up, sy * spanY);
    // 飞行方向：朝右下，带随机角度
    const dir = new THREE.Vector3()
      .addScaledVector(right, 1)
      .addScaledVector(up, -0.5 - Math.random() * 0.4)
      .normalize();

    mesh.position.copy(start);
    // 让 plane 的长边(x)对齐飞行方向：构造朝向矩阵
    orientAlong(mesh, dir, fwd);

    scene.add(mesh);
    meteors.push({
      mesh, dir,
      speed: 320 + Math.random() * 260,
      life: 0, maxLife: 1.6 + Math.random() * 1.2,
      peak: 0.85 + Math.random() * 0.15,
    });
  }

  // 让 mesh 的局部 +x 指向 dir，法线朝向相机(fwd 反向)
  const _m = new THREE.Matrix4();
  function orientAlong(mesh, dir, fwd) {
    const xAxis = dir.clone().normalize();
    const zAxis = fwd.clone().multiplyScalar(-1).normalize(); // 面向相机
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
    // 重新正交化 z
    zAxis.crossVectors(xAxis, yAxis).normalize();
    _m.makeBasis(xAxis, yAxis, zAxis);
    mesh.quaternion.setFromRotationMatrix(_m);
  }

  function update(dt, active) {
    // 仅在 active(音乐播放) 时持续生成；约每 0.5~1.1s 一颗
    if (active) {
      spawnAcc -= dt;
      if (spawnAcc <= 0) {
        spawn();
        if (Math.random() < 0.25) spawn();    // 偶尔成对
        spawnAcc = 0.5 + Math.random() * 0.6;
      }
    }
    // 推进已有流星
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.life += dt;
      m.mesh.position.addScaledVector(m.dir, m.speed * dt);
      // 淡入(前15%)→保持→淡出(后40%)
      const t = m.life / m.maxLife;
      let op;
      if (t < 0.15) op = (t / 0.15);
      else if (t > 0.6) op = Math.max(0, (1 - t) / 0.4);
      else op = 1;
      m.mesh.material.opacity = op * m.peak;
      if (m.life >= m.maxLife) {
        scene.remove(m.mesh);
        m.mesh.geometry.dispose();
        m.mesh.material.dispose();
        meteors.splice(i, 1);
      }
    }
  }

  // 立即清空（停止音乐时不强制清，让在飞的自然消失；保留接口）
  function clear() {
    meteors.forEach(m => {
      scene.remove(m.mesh); m.mesh.geometry.dispose(); m.mesh.material.dispose();
    });
    meteors.length = 0;
  }

  return { init, update, clear, count: () => meteors.length };
})();
