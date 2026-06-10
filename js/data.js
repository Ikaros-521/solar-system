/* ============================================================
   太阳系仿真 · 数据层
   轨道根数来源：NASA JPL —— Keplerian Elements for Approximate
   Positions of the Major Planets (J2000, 1800–2050 有效)
   a 半长轴(AU) · e 偏心率 · i 轨道倾角(°) · L 平黄经(°)
   varpi 近日点黄经(°) · Omega 升交点黄经(°)
   带 "Rate" 后缀的是每儒略世纪(36525 天)的变化率
   ============================================================ */

// 物理常量 ----------------------------------------------------
const AU_KM = 149597870.7;       // 1 天文单位 = 多少公里
const DEG = Math.PI / 180;

// J2000 历元（2000-01-01 12:00 TT）对应的儒略日
const J2000 = 2451545.0;

// 八大行星 + 冥王星轨道根数 -----------------------------------
// 每个元素：[J2000 值, 每世纪变化率]
const PLANETS = [
  {
    id: 'mercury', name: '水星', en: 'Mercury',
    color: 0x9c8d7e, texture: '2k_mercury.jpg',
    radiusKm: 2439.7, rotationHours: 1407.6, axialTilt: 0.034,
    a:[0.38709927, 0.00000037], e:[0.20563593, 0.00001906],
    i:[7.00497902,-0.00594749], L:[252.25032350,149472.67411175],
    varpi:[77.45779628, 0.16047689], Omega:[48.33076593,-0.12534081],
  },
  {
    id: 'venus', name: '金星', en: 'Venus',
    color: 0xd9b38c, texture: '2k_venus_atmosphere.jpg',
    radiusKm: 6051.8, rotationHours: -5832.5, axialTilt: 177.4,
    a:[0.72333566, 0.00000390], e:[0.00677672,-0.00004107],
    i:[3.39467605,-0.00078890], L:[181.97909950,58517.81538729],
    varpi:[131.60246718, 0.00268329], Omega:[76.67984255,-0.27769418],
  },
  {
    id: 'earth', name: '地球', en: 'Earth',
    color: 0x4d7cb5, texture: '2k_earth_daymap.jpg',
    radiusKm: 6371.0, rotationHours: 23.93, axialTilt: 23.44,
    a:[1.00000261, 0.00000562], e:[0.01671123,-0.00004392],
    i:[-0.00001531,-0.01294668], L:[100.46457166,35999.37244981],
    varpi:[102.93768193, 0.32327364], Omega:[0.0, 0.0],
  },
  {
    id: 'mars', name: '火星', en: 'Mars',
    color: 0xc1502a, texture: '2k_mars.jpg',
    radiusKm: 3389.5, rotationHours: 24.62, axialTilt: 25.19,
    a:[1.52371034, 0.00001847], e:[0.09339410, 0.00007882],
    i:[1.84969142,-0.00813131], L:[-4.55343205,19140.30268499],
    varpi:[-23.94362959, 0.44441088], Omega:[49.55953891,-0.29257343],
  },
  {
    id: 'jupiter', name: '木星', en: 'Jupiter',
    color: 0xc7a87b, texture: '2k_jupiter.jpg',
    radiusKm: 69911, rotationHours: 9.93, axialTilt: 3.13,
    a:[5.20288700,-0.00011607], e:[0.04838624,-0.00013253],
    i:[1.30439695,-0.00183714], L:[34.39644051,3034.74612775],
    varpi:[14.72847983, 0.21252668], Omega:[100.47390909, 0.20469106],
  },
  {
    id: 'saturn', name: '土星', en: 'Saturn',
    color: 0xd8c89a, texture: '2k_saturn.jpg', ring: true,
    radiusKm: 58232, rotationHours: 10.66, axialTilt: 26.73,
    a:[9.53667594,-0.00125060], e:[0.05386179,-0.00050991],
    i:[2.48599187, 0.00193609], L:[49.95424423,1222.49362201],
    varpi:[92.59887831,-0.41897216], Omega:[113.66242448,-0.28867794],
  },
  {
    id: 'uranus', name: '天王星', en: 'Uranus',
    color: 0x9fd4de, texture: '2k_uranus.jpg', ring: 'thin',
    radiusKm: 25362, rotationHours: -17.24, axialTilt: 97.77,
    a:[19.18916464,-0.00196176], e:[0.04725744,-0.00004397],
    i:[0.77263783,-0.00242939], L:[313.23810451,428.48202785],
    varpi:[170.95427630, 0.40805281], Omega:[74.01692503, 0.04240589],
  },
  {
    id: 'neptune', name: '海王星', en: 'Neptune',
    color: 0x3f66c4, texture: '2k_neptune.jpg',
    radiusKm: 24622, rotationHours: 16.11, axialTilt: 28.32,
    a:[30.06992276, 0.00026291], e:[0.00859048, 0.00005105],
    i:[1.77004347, 0.00035372], L:[-55.12002969,218.45945325],
    varpi:[44.96476227,-0.32241464], Omega:[131.78422574,-0.00508664],
  },
  {
    id: 'pluto', name: '冥王星', en: 'Pluto', dwarf: true,
    color: 0xb8a088, texture: '2k_pluto.jpg',
    radiusKm: 1188, rotationHours: -153.3, axialTilt: 122.5,
    a:[39.48211675,-0.00031596], e:[0.24882730, 0.00005170],
    i:[17.14001206, 0.00004818], L:[238.92903833,145.20780515],
    varpi:[224.06891629,-0.04062942], Omega:[110.30393684,-0.01183482],
  },
];

window.SS_CONST = { AU_KM, DEG, J2000 };
window.SS_PLANETS = PLANETS;
