/* 把 textures/ 下的图片缩放 + base64 内嵌进 js/textures.js
   解决 file:// 下 WebGL 无法加载本地图片的 CORS 问题（tainted canvas）。
   缩放是为了控制文件体积——球面贴图 1024 宽足够，天球背景 4096 + 轻微模糊。 */
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const TEX = path.join(__dirname, 'textures');
const OUT = path.join(__dirname, 'js', 'textures.js');

// [文件名, 目标宽, 质量]  —— 高度按 2:1 等比
const jobs = [
  ['2k_sun.jpg', 1024, 80],
  ['2k_mercury.jpg', 1024, 80],
  ['2k_venus_atmosphere.jpg', 1024, 80],
  ['2k_earth_daymap.jpg', 1024, 82],
  ['2k_earth_nightmap.jpg', 1024, 80],
  ['2k_earth_clouds.jpg', 1024, 78],
  ['2k_moon.jpg', 768, 80],
  ['2k_mars.jpg', 1024, 80],
  ['2k_jupiter.jpg', 1024, 82],
  ['2k_saturn.jpg', 1024, 80],
  ['2k_uranus.jpg', 1024, 80],
  ['2k_neptune.jpg', 1024, 80],
  ['2k_pluto.jpg', 1024, 80],
];

(async () => {
  const map = {};
  for (const [name, width, q] of jobs) {
    const buf = await sharp(path.join(TEX, name))
      .resize({ width, withoutEnlargement: true })
      .jpeg({ quality: q })
      .toBuffer();
    map[name] = 'data:image/jpeg;base64,' + buf.toString('base64');
    console.log(name, '->', (buf.length / 1024).toFixed(0) + 'KB');
  }
  // 银河天球：4K + 轻微模糊，抹平 JPEG 块状伪影，保留真实银河质感
  {
    const name = '8k_stars_milky_way.jpg';
    const buf = await sharp(path.join(TEX, name))
      .resize({ width: 4096, withoutEnlargement: true })
      .blur(0.8)
      .jpeg({ quality: 90 })
      .toBuffer();
    map[name] = 'data:image/jpeg;base64,' + buf.toString('base64');
    console.log(name, '->', (buf.length / 1024).toFixed(0) + 'KB');
  }
  // 土星环 alpha PNG（要保留透明），缩到 1024 宽
  {
    const name = '2k_saturn_ring_alpha.png';
    const buf = await sharp(path.join(TEX, name))
      .resize({ width: 1024, withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();
    map[name] = 'data:image/png;base64,' + buf.toString('base64');
    console.log(name, '->', (buf.length / 1024).toFixed(0) + 'KB');
  }

  const js = '/* 自动生成：内嵌纹理数据（base64）。请勿手改。\n' +
    '   重新生成： node build-textures.js */\n' +
    'window.SS_TEX = ' + JSON.stringify(map) + ';\n';
  fs.writeFileSync(OUT, js);
  const totalMB = (fs.statSync(OUT).size / 1048576).toFixed(2);
  console.log('\nwrote js/textures.js  (' + totalMB + ' MB)');
})();
