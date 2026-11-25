(() => {
  let music = null;
  const requestedVolume = Number.parseFloat(document.body.dataset.backgroundVolume);
  const volume = Number.isFinite(requestedVolume) ? Math.max(0, Math.min(1, requestedVolume)) : 0.4;

  function startMusic() {
    if (!music || !music.paused || (music.ended && !music.loop)) return;
    music.play().catch(() => {
      // Autoplay may be blocked; retry after the next user gesture.
    });
  }

  window.setBackgroundMusic = (source, options = {}) => {
    if (music) {
      music.pause();
      music.currentTime = 0;
    }
    if (!source) {
      music = null;
      return;
    }
    music = new Audio(source);
    music.volume = volume;
    music.loop = options.loop !== false;
    music.preload = "auto";
    startMusic();
  };

  window.setBackgroundMusic(document.body.dataset.backgroundMusic);
  document.addEventListener("pointerdown", startMusic);
  document.addEventListener("keydown", startMusic);
})();
