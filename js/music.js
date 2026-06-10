/* ============================================================
   太阳系仿真 · 音乐播放器
   用 iTunes Search API（免 key / CORS 开放）搜索歌曲，
   播放 30 秒预览片段。播放时置 window.SS_MUSIC_PLAYING=true，
   驱动流星系统喷发。
   ============================================================ */

window.SS_MUSIC = (function () {
  const audio = new Audio();
  audio.preload = 'auto';
  let current = null;        // 当前曲目对象
  let results = [];          // 搜索结果
  let onState = null;        // UI 状态回调

  // 全局播放标志（流星系统读取）
  window.SS_MUSIC_PLAYING = false;

  function setPlaying(v) {
    window.SS_MUSIC_PLAYING = v;
    if (onState) onState();
  }

  audio.addEventListener('play', () => setPlaying(true));
  audio.addEventListener('pause', () => setPlaying(false));
  audio.addEventListener('ended', () => { setPlaying(false); if (onState) onState(); });
  audio.addEventListener('timeupdate', () => { if (onState) onState(); });

  // 搜索：返回 [{id,title,artist,art,preview}]
  async function search(term) {
    const url = 'https://itunes.apple.com/search?term=' +
      encodeURIComponent(term) + '&media=music&entity=song&limit=18';
    const res = await fetch(url);
    if (!res.ok) throw new Error('搜索失败 HTTP ' + res.status);
    const data = await res.json();
    results = (data.results || [])
      .filter(r => r.previewUrl)
      .map(r => ({
        id: r.trackId,
        title: r.trackName,
        artist: r.artistName,
        album: r.collectionName,
        art: (r.artworkUrl100 || '').replace('100x100', '300x300'),
        preview: r.previewUrl,
      }));
    return results;
  }

  function playTrack(track) {
    current = track;
    audio.src = track.preview;
    audio.play().catch(e => { console.warn('播放失败', e); });
    if (onState) onState();
  }

  function toggle() {
    if (!current) return;
    if (audio.paused) audio.play().catch(()=>{}); else audio.pause();
  }

  function seek(frac) {
    if (current && audio.duration) audio.currentTime = frac * audio.duration;
  }

  function getState() {
    return {
      current, results,
      playing: !audio.paused && !!current,
      time: audio.currentTime || 0,
      duration: audio.duration || 30,
    };
  }

  function setOnState(fn) { onState = fn; }

  return { search, playTrack, toggle, seek, getState, setOnState };
})();
