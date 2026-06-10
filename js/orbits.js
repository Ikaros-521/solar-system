/* ============================================================
   太阳系仿真 · 轨道解算
   实现 JPL 文档的算法：由开普勒根数求某时刻的日心黄道坐标
   1) 按时间线性外推 6 个根数
   2) 解开普勒方程 M = E - e*sinE（牛顿迭代）
   3) 在轨道平面内求位置，再三次旋转到 J2000 黄道系
   ============================================================ */

(function () {
  const { DEG, J2000 } = window.SS_CONST;

  // 公历日期 → 儒略日
  function dateToJD(date) {
    return date.getTime() / 86400000 + 2440587.5;
  }

  // 把角度规整到 [-180,180]，提升迭代稳定性
  function wrapDeg(d) {
    d = d % 360;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  }

  // 解开普勒方程，返回偏近点角 E(弧度)
  function solveKepler(M, e) {
    const Mr = M * DEG;
    let E = Mr + e * Math.sin(Mr);          // 初值
    for (let k = 0; k < 8; k++) {
      const dM = Mr - (E - e * Math.sin(E));
      const dE = dM / (1 - e * Math.cos(E));
      E += dE;
      if (Math.abs(dE) < 1e-9) break;
    }
    return E;
  }

  // 计算某行星在给定儒略日的日心黄道坐标（单位 AU）
  // 返回 {x,y,z}，采用 J2000 黄道系：x 指向春分点，z 指向黄北极
  function planetPosition(p, jd) {
    const T = (jd - J2000) / 36525;          // 儒略世纪数
    const a = p.a[0] + p.a[1] * T;
    const e = p.e[0] + p.e[1] * T;
    const i = (p.i[0] + p.i[1] * T) * DEG;
    const L = p.L[0] + p.L[1] * T;
    const varpi = p.varpi[0] + p.varpi[1] * T;
    const Omega = p.Omega[0] + p.Omega[1] * T;

    // 近点角参数
    const omega = (varpi - Omega) * DEG;     // 近日点幅角
    let M = wrapDeg(L - varpi);              // 平近点角
    const E = solveKepler(M, e);

    // 轨道平面内坐标（x' 指向近日点）
    const xp = a * (Math.cos(E) - e);
    const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);

    // 三次旋转：近日点幅角 ω → 倾角 i → 升交点黄经 Ω
    const cosO = Math.cos(Omega * DEG), sinO = Math.sin(Omega * DEG);
    const cosw = Math.cos(omega), sinw = Math.sin(omega);
    const cosi = Math.cos(i), sini = Math.sin(i);

    const x = (cosO * cosw - sinO * sinw * cosi) * xp +
              (-cosO * sinw - sinO * cosw * cosi) * yp;
    const y = (sinO * cosw + cosO * sinw * cosi) * xp +
              (-sinO * sinw + cosO * cosw * cosi) * yp;
    const z = (sinw * sini) * xp + (cosw * sini) * yp;

    // JPL 用黄道系 (x,y 黄道面, z 黄北)；Three.js 用 y-up。
    // 映射：场景 X=日心x，场景 Z=-日心y（保持右手系朝向），场景 Y=日心z。
    return { x: x, y: z, z: -y, a: a, e: e };
  }

  // 采样整条轨道（一个完整周期），用于画轨道线。返回点数组(AU)
  function orbitCurve(p, jd, segments) {
    segments = segments || 256;
    const T = (jd - J2000) / 36525;
    const a = p.a[0] + p.a[1] * T;
    const e = p.e[0] + p.e[1] * T;
    const i = (p.i[0] + p.i[1] * T) * DEG;
    const varpi = p.varpi[0] + p.varpi[1] * T;
    const Omega = p.Omega[0] + p.Omega[1] * T;
    const omega = (varpi - Omega) * DEG;

    const cosO = Math.cos(Omega * DEG), sinO = Math.sin(Omega * DEG);
    const cosw = Math.cos(omega), sinw = Math.sin(omega);
    const cosi = Math.cos(i), sini = Math.sin(i);

    const pts = [];
    for (let s = 0; s <= segments; s++) {
      const E = (s / segments) * Math.PI * 2;   // 沿偏近点角均匀取点
      const xp = a * (Math.cos(E) - e);
      const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
      const x = (cosO * cosw - sinO * sinw * cosi) * xp +
                (-cosO * sinw - sinO * cosw * cosi) * yp;
      const y = (sinO * cosw + cosO * sinw * cosi) * xp +
                (-sinO * sinw + cosO * cosw * cosi) * yp;
      const z = (sinw * sini) * xp + (cosw * sini) * yp;
      pts.push({ x: x, y: z, z: -y });
    }
    return pts;
  }

  window.SS_ORBIT = { dateToJD, planetPosition, orbitCurve, solveKepler };
})();
