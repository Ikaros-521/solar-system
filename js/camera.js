/* ============================================================
   太阳系仿真 · 轨道相机
   自研球坐标相机：左键拖拽旋转 / 滚轮缩放 / 惯性 / 平滑聚焦跟随
   不依赖 OrbitControls，因为要支持「锁定跟随某行星」这一特性
   ============================================================ */

window.SS_CAMERA = function (camera, domElement) {
  const state = {
    target: new THREE.Vector3(0, 0, 0),   // 看向的点
    distance: 600,                          // 相机到 target 的距离
    theta: Math.PI * 0.25,                  // 方位角（绕 y）
    phi: Math.PI * 0.32,                    // 极角（与 y 轴夹角）
    // 阻尼用的目标值
    tTheta: Math.PI * 0.25, tPhi: Math.PI * 0.32, tDist: 600,
    tTarget: new THREE.Vector3(0, 0, 0),
    minDist: 18, maxDist: 50000,
    follow: null,                            // 跟随的 group（null=自由）
    followRadius: 0,                         // 跟随目标半径（用于动态缩放范围）
    followOffset: 30,
    cinematic: false,                        // 特写动画模式
    cineAge: 0,                              // 特写已运行时长
  };

  let dragging = false, lastX = 0, lastY = 0;
  let vTheta = 0, vPhi = 0;                  // 角速度（惯性）

  // 跟随行星时允许抵近到表面附近；自由视角仍用全局 minDist
  function distLimits() {
    if (state.follow && state.followRadius > 0) {
      return {
        min: Math.max(state.followRadius * 1.08, 2),
        max: state.maxDist,
      };
    }
    return { min: state.minDist, max: state.maxDist };
  }
  function clampDist(d) {
    const { min, max } = distLimits();
    return Math.max(min, Math.min(max, d));
  }

  function onDown(e) {
    dragging = true;
    lastX = e.clientX; lastY = e.clientY;
    vTheta = vPhi = 0;
    state.cinematic = false;          // 拖拽即退出特写动画
    domElement.style.cursor = 'grabbing';
  }
  function onMove(e) {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    const k = 0.005;
    state.tTheta -= dx * k;
    state.tPhi -= dy * k;
    state.tPhi = Math.max(0.05, Math.min(Math.PI - 0.05, state.tPhi));
    vTheta = -dx * k; vPhi = -dy * k;
  }
  function onUp() { dragging = false; domElement.style.cursor = 'grab'; }

  function onWheel(e) {
    e.preventDefault();
    const f = Math.pow(0.92, -e.deltaY * 0.025);
    state.tDist = clampDist(state.tDist * f);
  }

  // 触屏：单指旋转 / 双指捏合缩放
  let pinchDist = 0;
  function touchStart(e) {
    if (e.touches.length === 1) {
      dragging = true; lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
      vTheta = vPhi = 0;
    } else if (e.touches.length === 2) {
      dragging = false;
      pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY);
    }
  }
  function touchMove(e) {
    e.preventDefault();
    if (e.touches.length === 1 && dragging) {
      const dx = e.touches[0].clientX - lastX, dy = e.touches[0].clientY - lastY;
      lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
      const k = 0.006;
      state.tTheta -= dx * k; state.tPhi -= dy * k;
      state.tPhi = Math.max(0.05, Math.min(Math.PI - 0.05, state.tPhi));
      vTheta = -dx * k; vPhi = -dy * k;
    } else if (e.touches.length === 2) {
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY);
      if (pinchDist) {
        const ratio = pinchDist / d;
        state.tDist = clampDist(state.tDist * Math.pow(ratio, 1.6));
      }
      pinchDist = d;
    }
  }
  function touchEnd() { dragging = false; pinchDist = 0; }

  domElement.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  domElement.addEventListener('wheel', onWheel, { passive: false });
  domElement.addEventListener('touchstart', touchStart, { passive: false });
  domElement.addEventListener('touchmove', touchMove, { passive: false });
  domElement.addEventListener('touchend', touchEnd);
  domElement.style.cursor = 'grab';

  // 聚焦某个 group：平滑过渡到合适的观察距离
  function focusOn(group, radius) {
    const same = state.follow === group;
    state.follow = group;
    state.followRadius = radius;
    state.followOffset = Math.max(radius * 4.5, 14);
    if (!same) state.tDist = clampDist(state.followOffset);
  }
  function focusSun() {
    state.follow = null;
    state.followRadius = 0;
    state.tTarget.set(0, 0, 0);
    state.tDist = 600;
  }
  function freeFly() { state.follow = null; state.followRadius = 0; state.cinematic = false; }

  // 特写动画（小米动态壁纸风）：从深空缓降抵近，持续缓慢环绕 + 俯仰起伏
  function startCinematic(group, radius) {
    state.follow = group;
    state.followRadius = radius;
    state.cinematic = true;
    state.cineAge = 0;
    const near = Math.max(radius * 3.0, 10);
    state.followOffset = near;
    // 从远处起手（先拉远，update 里再缓缓抵近 near）
    state.distance = near * 6;
    state.tDist = near;
    state.tPhi = 1.15;        // 略微俯视
    state.tPhi = Math.max(0.05, Math.min(Math.PI - 0.05, state.tPhi));
  }

  // 每帧更新
  function update(dt) {
    dt = dt || 0.016;
    // 跟随目标位置
    if (state.follow) {
      state.follow.getWorldPosition(state.tTarget);
    }
    // 特写动画：持续缓慢环绕 + 俯仰呼吸（小米动态壁纸风）
    if (state.cinematic && !dragging) {
      state.cineAge += dt;
      state.tTheta += 0.06 * dt;                       // 极慢环绕
      // phi 在 1.05~1.35 间正弦呼吸
      state.tPhi = 1.2 + Math.sin(state.cineAge * 0.18) * 0.15;
      state.tPhi = Math.max(0.05, Math.min(Math.PI - 0.05, state.tPhi));
    }
    // 惯性（未拖拽时继续滑动并衰减）
    if (!dragging) {
      state.tTheta += vTheta;
      state.tPhi += vPhi;
      state.tPhi = Math.max(0.05, Math.min(Math.PI - 0.05, state.tPhi));
      vTheta *= 0.93; vPhi *= 0.93;
      if (Math.abs(vTheta) < 1e-5) vTheta = 0;
      if (Math.abs(vPhi) < 1e-5) vPhi = 0;
    }
    // 阻尼插值
    const lerp = 0.12;
    state.theta += (state.tTheta - state.theta) * lerp;
    state.phi += (state.tPhi - state.phi) * lerp;
    state.distance += (state.tDist - state.distance) * lerp;
    state.target.lerp(state.tTarget, lerp);

    // 球坐标 → 笛卡尔
    const sinP = Math.sin(state.phi);
    camera.position.set(
      state.target.x + state.distance * sinP * Math.sin(state.theta),
      state.target.y + state.distance * Math.cos(state.phi),
      state.target.z + state.distance * sinP * Math.cos(state.theta)
    );
    camera.lookAt(state.target);
  }

  return { state, update, focusOn, focusSun, freeFly, startCinematic,
    setTheta: (t) => { state.tTheta = t; },
    nudgeTheta: (d) => { state.tTheta += d; } };
};
