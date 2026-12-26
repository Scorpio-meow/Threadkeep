const SOUND_EFFECT_FILES = {
  save: 'sounds/save.ogg',
  copy: 'sounds/copy.ogg',
  delete: 'sounds/delete.ogg',
  undo: 'sounds/undo.ogg',
  complete: 'sounds/complete.ogg',
  error: 'sounds/error.ogg'
};
const BACKGROUND_MUSIC_FILE = 'sounds/background-music.ogg';
const SOUND_EFFECT_GAIN = 0.6;
const BACKGROUND_MUSIC_GAIN = 0.3;
const MUSIC_FADE_IN_SECONDS = 1.8;
const MUSIC_FADE_OUT_SECONDS = 0.4;
const soundAudio = {
  context: null,
  buffers: new Map(),
  musicPlayer: null,
  musicPlaying: false,
  effectsEnabled: false,
  musicEnabled: false,
  preferencesReady: null,
  listeners: new Set(),
  waitingForGesture: false
};
function applySoundPreferences(stored) {
  if (SOUND_EFFECTS_KEY in stored) soundAudio.effectsEnabled = stored[SOUND_EFFECTS_KEY] !== false;
  if (BACKGROUND_MUSIC_KEY in stored) soundAudio.musicEnabled = stored[BACKGROUND_MUSIC_KEY] === true;
}
async function readSoundPreferences() {
  const stored = await chrome.storage.local.get([SOUND_EFFECTS_KEY, BACKGROUND_MUSIC_KEY]);
  soundAudio.effectsEnabled = stored[SOUND_EFFECTS_KEY] !== false;
  soundAudio.musicEnabled = stored[BACKGROUND_MUSIC_KEY] === true;
}
function loadSoundPreferences() {
  if (!soundAudio.preferencesReady) {
    soundAudio.preferencesReady = readSoundPreferences();
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !(SOUND_EFFECTS_KEY in changes || BACKGROUND_MUSIC_KEY in changes)) return;
      const next = {};
      if (SOUND_EFFECTS_KEY in changes) next[SOUND_EFFECTS_KEY] = changes[SOUND_EFFECTS_KEY].newValue;
      if (BACKGROUND_MUSIC_KEY in changes) next[BACKGROUND_MUSIC_KEY] = changes[BACKGROUND_MUSIC_KEY].newValue;
      applySoundPreferences(next);
      soundAudio.listeners.forEach((listener) => listener());
    });
  }
  return soundAudio.preferencesReady;
}
function onSoundPreferencesChange(listener) {
  soundAudio.listeners.add(listener);
}
function getSoundContext() {
  if (!soundAudio.context) {
    soundAudio.context = new AudioContext({ latencyHint: 'interactive' });
  }
  return soundAudio.context;
}
async function resumeSoundContext() {
  const context = getSoundContext();
  if (context.state === 'suspended') {
    try {
      await context.resume();
    } catch (_) { }
  }
  return context.state === 'running';
}
async function fetchAudioBuffer(path) {
  const response = await fetch(chrome.runtime.getURL(path));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return getSoundContext().decodeAudioData(await response.arrayBuffer());
}
async function loadAudioBuffer(path) {
  if (!soundAudio.buffers.has(path)) soundAudio.buffers.set(path, fetchAudioBuffer(path));
  try {
    return await soundAudio.buffers.get(path);
  } catch (err) {
    soundAudio.buffers.delete(path);
    throw err;
  }
}
async function playSound(name) {
  try {
    await loadSoundPreferences();
    if (!soundAudio.effectsEnabled || !(name in SOUND_EFFECT_FILES)) return;
    if (!(await resumeSoundContext())) return;
    const context = getSoundContext();
    const buffer = await loadAudioBuffer(SOUND_EFFECT_FILES[name]);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = SOUND_EFFECT_GAIN;
    source.connect(gain).connect(context.destination);
    source.start();
  } catch (err) {
    console.warn('[Threadkeep] 無法播放音效:', err);
  }
}
function fadeMusicTo(value, seconds) {
  const { gain } = soundAudio.musicPlayer;
  const now = getSoundContext().currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(value, now + seconds);
}
function getMusicPlayer() {
  if (!soundAudio.musicPlayer) {
    const context = getSoundContext();
    const element = new Audio(chrome.runtime.getURL(BACKGROUND_MUSIC_FILE));
    element.loop = true;
    const gain = context.createGain();
    gain.gain.value = 0;
    context.createMediaElementSource(element).connect(gain).connect(context.destination);
    soundAudio.musicPlayer = { element, gain, pauseTimer: 0 };
  }
  return soundAudio.musicPlayer;
}
async function startBackgroundMusic() {
  if (soundAudio.musicPlaying || !soundAudio.musicEnabled || document.hidden) return;
  const player = getMusicPlayer();
  clearTimeout(player.pauseTimer);
  soundAudio.musicPlaying = true;
  try {
    await player.element.play();
  } catch (err) {
    soundAudio.musicPlaying = false;
    throw err;
  }
  if (soundAudio.musicPlaying) fadeMusicTo(BACKGROUND_MUSIC_GAIN, MUSIC_FADE_IN_SECONDS);
}
function stopBackgroundMusic() {
  if (!soundAudio.musicPlaying) return;
  soundAudio.musicPlaying = false;
  const player = soundAudio.musicPlayer;
  fadeMusicTo(0, MUSIC_FADE_OUT_SECONDS);
  player.pauseTimer = setTimeout(() => player.element.pause(), MUSIC_FADE_OUT_SECONDS * 1000);
}
function resumeMusicOnGesture() {
  if (soundAudio.waitingForGesture) return;
  soundAudio.waitingForGesture = true;
  const resume = () => {
    soundAudio.waitingForGesture = false;
    document.removeEventListener('pointerdown', resume, true);
    document.removeEventListener('keydown', resume, true);
    void syncBackgroundMusic();
  };
  document.addEventListener('pointerdown', resume, true);
  document.addEventListener('keydown', resume, true);
}
async function syncBackgroundMusic() {
  try {
    await loadSoundPreferences();
    if (!soundAudio.musicEnabled || document.hidden) {
      stopBackgroundMusic();
      return;
    }
    if (!(await resumeSoundContext())) {
      resumeMusicOnGesture();
      return;
    }
    await startBackgroundMusic();
  } catch (err) {
    console.warn('[Threadkeep] 無法播放背景音樂:', err);
  }
}
function setupBackgroundMusic() {
  onSoundPreferencesChange(() => void syncBackgroundMusic());
  document.addEventListener('visibilitychange', () => void syncBackgroundMusic());
  void syncBackgroundMusic();
}
async function setupSoundSwitches({ effectsSwitch, musicSwitch }) {
  await loadSoundPreferences();
  const sync = () => {
    if (effectsSwitch) effectsSwitch.checked = soundAudio.effectsEnabled;
    if (musicSwitch) musicSwitch.checked = soundAudio.musicEnabled;
  };
  sync();
  onSoundPreferencesChange(sync);
  const saveSwitch = async (key, input) => {
    try {
      await chrome.storage.local.set({ [key]: input.checked });
      return true;
    } catch (err) {
      console.error('[Threadkeep] 無法儲存聲音設定:', err);
      sync();
      showToast('無法儲存聲音設定：' + err.message, { type: 'error' });
      return false;
    }
  };
  if (effectsSwitch) {
    effectsSwitch.addEventListener('change', async () => {
      if (await saveSwitch(SOUND_EFFECTS_KEY, effectsSwitch) && effectsSwitch.checked) void playSound('save');
    });
  }
  if (musicSwitch) {
    musicSwitch.addEventListener('change', () => void saveSwitch(BACKGROUND_MUSIC_KEY, musicSwitch));
  }
}