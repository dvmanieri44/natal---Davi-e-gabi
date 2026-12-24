const tabs = [...document.querySelectorAll('[role="tab"]')];
const musicToggle = document.getElementById('music-toggle');
const firstTrack = document.getElementById('bg-music');
const secondTrack = document.getElementById('bg-music-alt');
const yearbookTrack = document.getElementById('bg-music-2026');
const gabiTrack = document.getElementById('bg-music-gabi');
const daviTrack = document.getElementById('bg-music-davi');
const letterTrack = document.getElementById('bg-music-carta');
const chapterTracks = new Map([
  ['gabi-2026', gabiTrack],
  ['davi-2026', daviTrack],
  ['nos-dois-2026', gabiTrack],
]);
const yearbookMusicToggles = document.querySelectorAll('.yearbook-music-toggle');
const yearbookFadeMs = 1600;
const letterTrackStartSec = 127.0;
const letterTrackSwellSec = 132.2;
const letterTrackOpenSec = 136.4;
const letterTrackFadeMs = 3800;
const letterTrackVolume = .58;
const yearbookTracks = new Map([...new Set([yearbookTrack, ...chapterTracks.values(), letterTrack])].map(track => {
  track.volume = 0;
  return [track, { gain: null, fadeFrame: 0, pauseTimer: 0 }];
}));

let selectedEdition;
let activeTrack = firstTrack;
let musicPreference = 'auto';
let yearbookMusicEnabled = true;
let yearbookChapterTrack = yearbookTrack;
let yearbookTarget = null;
let yearbookAudioContext = null;
let pendingTrackStart = null;
let letterTrackStartedAt = 0;

function syncMusicButton() {
  musicToggle.setAttribute('aria-pressed', String(!activeTrack.paused));
  const label = yearbookTarget && !yearbookTarget.paused ? 'Pausar música' : 'Tocar música';
  for (const toggle of yearbookMusicToggles) {
    toggle.textContent = label;
  }
}

function prepareYearbookAudio() {
  // A página aberta como arquivo precisa usar a saída nativa do elemento de áudio.
  if (location.protocol === 'file:') {
    return;
  }
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!yearbookAudioContext && AudioContext) {
    yearbookAudioContext = new AudioContext();
    for (const [track, mix] of yearbookTracks) {
      const gainNode = yearbookAudioContext.createGain();
      mix.gain = gainNode.gain;
      mix.gain.value = 0;
      const source = yearbookAudioContext.createMediaElementSource(track);
      source.connect(gainNode);
      gainNode.connect(yearbookAudioContext.destination);
      track.volume = 1;
    }
  }
  if (yearbookAudioContext?.state === 'suspended') {
    yearbookAudioContext.resume().catch(() => {});
  }
}

function seekTrackTo(track, seconds) {
  const apply = () => {
    try {
      if (!Number.isFinite(track.duration) || seconds < track.duration) {
        track.currentTime = seconds;
      }
    } catch {}
  };
  if (track.readyState >= 1) {
    apply();
  } else {
    track.addEventListener('loadedmetadata', apply, { once: true });
    if (track.preload === 'none') {
      track.preload = 'auto';
    }
    if (track.networkState === HTMLMediaElement.NETWORK_EMPTY) {
      track.load();
    }
  }
}

function fadeYearbookTrack(track, level, duration, { pauseOnZero = true, curve = 'linear' } = {}) {
  const mix = yearbookTracks.get(track);
  clearTimeout(mix.pauseTimer);
  cancelAnimationFrame(mix.fadeFrame);

  if (mix.gain) {
    const now = yearbookAudioContext.currentTime;
    if (mix.gain.cancelAndHoldAtTime) {
      mix.gain.cancelAndHoldAtTime(now);
    } else {
      const current = mix.gain.value;
      mix.gain.cancelScheduledValues(now);
      mix.gain.setValueAtTime(current, now);
    }
    if (duration) {
      const startVal = mix.gain.value;
      const durSec = duration / 1000;
      if (curve === 'ease-in' && level > startVal) {
        mix.gain.linearRampToValueAtTime(startVal + (level - startVal) * .16, now + durSec * .35);
        mix.gain.linearRampToValueAtTime(startVal + (level - startVal) * .56, now + durSec * .72);
        mix.gain.linearRampToValueAtTime(level, now + durSec);
      } else {
        mix.gain.linearRampToValueAtTime(level, now + durSec);
      }
    } else {
      mix.gain.setValueAtTime(level, now);
    }
  } else if (duration) {
    const initial = track.volume;
    const started = performance.now();
    const fade = now => {
      const progress = Math.max(0, Math.min((now - started) / duration, 1));
      const eased = curve === 'ease-in' && level > initial
        ? progress * progress * (2 - progress)
        : progress;
      track.volume = initial + (level - initial) * eased;
      if (progress < 1) {
        mix.fadeFrame = requestAnimationFrame(fade);
      }
    };
    mix.fadeFrame = requestAnimationFrame(fade);
  } else {
    track.volume = level;
  }

  if (level === 0 && pauseOnZero) {
    if (duration) {
      mix.pauseTimer = setTimeout(() => track.pause(), duration);
    } else {
      track.pause();
    }
  }
}

function syncYearbookPlayback(requested, stopImmediately) {
  const startConfig = requested && pendingTrackStart?.track === requested ? pendingTrackStart : null;
  if (startConfig) {
    pendingTrackStart = null;
  }

  if (!stopImmediately && !startConfig && requested === yearbookTarget && (!requested || !requested.paused)) {
    return;
  }
  yearbookTarget = requested;

  if (!requested) {
    for (const track of yearbookTracks.keys()) {
      fadeYearbookTrack(track, 0, stopImmediately ? 0 : yearbookFadeMs);
    }
    return;
  }

  prepareYearbookAudio();
  clearTimeout(yearbookTracks.get(requested).pauseTimer);

  const fadeInMs = startConfig?.fadeMs ?? yearbookFadeMs;
  const targetLevel = startConfig?.targetLevel ?? (requested === letterTrack ? letterTrackVolume : .5);
  const fadeCurve = startConfig?.curve ?? (requested === letterTrack ? 'ease-in' : 'linear');

  if (startConfig) {
    fadeYearbookTrack(requested, 0, 0, { pauseOnZero: false });
    for (const track of yearbookTracks.keys()) {
      if (track !== requested) {
        fadeYearbookTrack(track, 0, yearbookFadeMs);
      }
    }
    if (typeof startConfig.startAt === 'number') {
      seekTrackTo(requested, startConfig.startAt);
    }
  }

  requested.play().then(() => {
    if (yearbookTarget !== requested) {
      return;
    }
    if (typeof startConfig?.startAt === 'number' && Math.abs(requested.currentTime - startConfig.startAt) > 1.2) {
      seekTrackTo(requested, startConfig.startAt);
    }
    for (const track of yearbookTracks.keys()) {
      if (track === requested) {
        fadeYearbookTrack(track, targetLevel, fadeInMs, { curve: fadeCurve });
      } else {
        fadeYearbookTrack(track, 0, yearbookFadeMs);
      }
    }
  }).catch(() => {
    if (yearbookTarget === requested && requested.paused) {
      for (const track of yearbookTracks.keys()) {
        fadeYearbookTrack(track, 0, yearbookFadeMs);
      }
    }
    syncMusicButton();
  });
}

function syncPlayback() {
  const inYearbook = selectedEdition === tabs[1] && (!yearbook.hidden || !yearbookEntry.hidden);
  syncYearbookPlayback(inYearbook && yearbookMusicEnabled ? yearbookChapterTrack : null, !inYearbook);

  if (selectedEdition === tabs[0] && musicPreference === 'on') {
    activeTrack.play().catch(syncMusicButton);
  } else {
    activeTrack.pause();
  }
  syncMusicButton();
}

function setYearbookChapterTrack(track) {
  if (track !== yearbookChapterTrack) {
    yearbookChapterTrack = track;
    syncPlayback();
  }
}

function startLetterTrack() {
  const recentlyStarted = yearbookChapterTrack === letterTrack
    && performance.now() - letterTrackStartedAt < 2400;
  if (recentlyStarted) {
    return;
  }
  letterTrackStartedAt = performance.now();
  yearbookChapterTrack = letterTrack;
  if (yearbookMusicEnabled) {
    pendingTrackStart = {
      track: letterTrack,
      startAt: letterTrackStartSec,
      fadeMs: letterTrackFadeMs,
      targetLevel: letterTrackVolume,
      curve: 'ease-in',
    };
  } else {
    seekTrackTo(letterTrack, letterTrackStartSec);
  }
  syncPlayback();
}

for (const track of [firstTrack, secondTrack, ...yearbookTracks.keys()]) {
  track.addEventListener('play', syncMusicButton);
  track.addEventListener('pause', syncMusicButton);
  track.addEventListener('error', syncMusicButton);
}

musicToggle.addEventListener('click', () => {
  musicPreference = activeTrack.paused ? 'on' : 'off';
  syncPlayback();
});

for (const toggle of yearbookMusicToggles) {
  toggle.addEventListener('click', () => {
    yearbookMusicEnabled = !yearbookTarget || yearbookTarget.paused;
    syncPlayback();
  });
}

function selectEdition(tab, { updateUrl = false, focus = false } = {}) {
  const previousFocus = document.activeElement;
  if (focus) {
    tab.focus();
  }
  if (tab === selectedEdition) {
    return;
  }

  selectedEdition = tab;
  const selectedId = tab.getAttribute('aria-controls');

  for (const option of tabs) {
    const isSelected = option === tab;
    option.setAttribute('aria-selected', String(isSelected));
    option.tabIndex = isSelected ? 0 : -1;
    document.getElementById(option.getAttribute('aria-controls')).hidden = !isSelected;
  }

  musicToggle.hidden = selectedEdition !== tabs[0];
  syncPlayback();
  for (const video of readerContent.querySelectorAll('video')) {
    if (selectedEdition === tabs[1] && !reader.hidden) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  if (!focus && (tabs.includes(previousFocus) || previousFocus.closest('[hidden]'))) {
    tab.focus({ preventScroll: true });
  }

  if (updateUrl) {
    history.pushState(null, '', '#' + selectedId);
  }
}

function selectEditionFromUrl() {
  const fragment = document.getElementById(location.hash.slice(1));
  const panel = fragment?.closest('[role="tabpanel"]');
  const tab = tabs.find(option => option.getAttribute('aria-controls') === panel?.id);
  selectEdition(tab ?? tabs[0]);
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectEdition(tab, { updateUrl: true }));
  tab.addEventListener('keydown', event => {
    const positions = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (Object.hasOwn(positions, event.key)) {
      event.preventDefault();
      selectEdition(tabs[positions[event.key]], { updateUrl: true, focus: true });
    }
  });
});

const memories = document.getElementById('memories');
const yearbook = document.getElementById('memories-2026');
const yearbookEntry = document.getElementById('yearbook-entry');
const entrySound = document.getElementById('yearbook-entry-sound');

function effectsEnabled() {
  return !yearbook.classList.contains('effects-paused');
}

function setupEditionAccess(lock, content, password, transition) {
  const form = lock.querySelector('form');
  const passwordInput = form.querySelector('input[type="password"]');
  const passwordError = form.querySelector('.form-error');
  let opening = false;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (opening) {
      return;
    }
    if (passwordInput.value.trim() !== password) {
      passwordError.textContent = 'Senha incorreta. Tente novamente.';
      passwordInput.setAttribute('aria-invalid', 'true');
      passwordInput.value = '';
      passwordInput.focus();
      return;
    }

    opening = true;
    passwordInput.value = '';
    const reveal = () => {
      lock.hidden = true;
      content.hidden = false;
    };
    if (transition) {
      await transition(reveal);
    } else {
      reveal();
    }
    if (!content.closest('[hidden]')) {
      content.querySelector('h2').focus();
    }
  });

  passwordInput.addEventListener('input', () => {
    passwordInput.removeAttribute('aria-invalid');
    passwordError.textContent = '';
  });
}

const preloadedImages = new Map();
const maxPreloadCache = 10;

function preloadImage(src) {
  if (!src) {
    return Promise.resolve();
  }
  if (preloadedImages.has(src)) {
    return preloadedImages.get(src).ready;
  }
  if (preloadedImages.size >= maxPreloadCache) {
    const oldestKey = preloadedImages.keys().next().value;
    preloadedImages.delete(oldestKey);
  }
  const image = new Image();
  image.decoding = 'async';
  const loaded = new Promise(resolve => {
    image.addEventListener('load', resolve, { once: true });
    image.addEventListener('error', resolve, { once: true });
  });
  image.src = src;
  const ready = loaded.then(() => (
    image.naturalWidth > 0 && typeof image.decode === 'function'
      ? image.decode().catch(() => {})
      : undefined
  ));
  preloadedImages.set(src, { image, ready });
  return ready;
}

function preloadImageList(sources) {
  return Promise.all([...new Set(sources)].map(preloadImage));
}

function preloadUpcomingPhotos(startIndex, count = 2) {
  const sources = [];
  for (let offset = 1; offset <= count; offset++) {
    const item = photos[startIndex + offset];
    if (!item) {
      break;
    }
    for (const img of item.figure.querySelectorAll('img')) {
      const src = img.getAttribute('src');
      if (src) {
        sources.push(src);
      }
    }
  }
  if (sources.length) {
    preloadImageList(sources);
  }
}

const sceneImageSources = [
  'images/natal-pinheiro.webp',
  'images/sala-natal-2026.webp',
  'images/embrulho-2026.webp',
];
const sceneImagesReady = preloadImageList(sceneImageSources);

async function enterYearbook(reveal) {
  const waitImages = Promise.race([
    sceneImagesReady,
    new Promise(resolve => setTimeout(resolve, 1200)),
  ]);

  if (!effectsEnabled()) {
    await waitImages;
    reveal();
    syncPlayback();
    preloadUpcomingPhotos(-1, 2);
    return;
  }

  const main = yearbook.closest('main');
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const playStage = async stage => {
    yearbookEntry.dataset.stage = stage;
    await nextFrame();
    const anims = yearbookEntry.getAnimations({ subtree: true });
    if (anims.length) {
      await Promise.allSettled(anims.map(animation => animation.finished));
    }
  };

  yearbookEntry.hidden = false;
  main.inert = true;
  entrySound.play().catch(() => {});
  syncPlayback();
  try {
    await Promise.all([playStage('cover'), waitImages]);
    reveal();
    if (selectedEdition === tabs[1]) {
      window.scrollTo(0, 0);
    }
    preloadUpcomingPhotos(-1, 2);
    await playStage('reveal');
  } finally {
    yearbookEntry.hidden = true;
    delete yearbookEntry.dataset.stage;
    main.inert = false;
  }
}

setupEditionAccess(document.getElementById('edition-lock'), memories, '2025');
setupEditionAccess(document.getElementById('edition-lock-2026'), yearbook, '2026', enterYearbook);

const scene = yearbook.querySelector('.gift-scene');
const sceneTitle = document.getElementById('scene-title');
const sceneInstruction = scene.querySelector('.scene-instruction');
const sceneObject = scene.querySelector('.scene-object');
const objectLabel = sceneObject.querySelector('.scene-object-label');
const giftWrap = sceneObject.querySelector('.gift-wrap');
const giftAlbum = sceneObject.querySelector('.gift-album');
const giftSnow = giftWrap.querySelector('.gift-snow');
const envelope = sceneObject.querySelector('.gift-envelope');
const completeActions = scene.querySelector('.scene-complete-actions');
const completeLetterButton = completeActions.querySelector('.scene-complete-letter');
const completeArchiveButton = completeActions.querySelector('.scene-complete-archive');
const giftLights = scene.querySelector('.gift-lights');
const treeLights = scene.querySelector('.scene-tree-lights');
const ambientLights = scene.querySelector('.tree-ambient-lights');
const giftProgress = scene.querySelector('.gift-progress');
const effectsToggle = scene.querySelector('.gift-effects-toggle');
const archiveToggle = scene.querySelector('.gift-archive-toggle');
const archive = document.getElementById('yearbook-archive');
const archiveLetter = archive.querySelector('.archive-letter');
const unwrapping = document.getElementById('gift-unwrapping');
const unwrapBox = unwrapping.querySelector('.unwrap-box');
const unwrapHint = unwrapping.querySelector('.unwrap-hint');
const unwrapSteps = [...unwrapping.querySelectorAll('.unwrap-steps li')];
const wrappingScraps = [...unwrapping.querySelectorAll('.unwrap-scrap')];
const wrappingRibbon = unwrapping.querySelector('.unwrap-ribbon');
const tearButton = unwrapping.querySelector('.unwrap-tear');
const unwrapBackButton = unwrapping.querySelector('.unwrap-back');
const paperTear = document.getElementById('paper-tear-sound');
const reader = document.getElementById('gift-reader');
const readerTitle = document.getElementById('gift-reader-title');
const coronaSky = reader.querySelector('.corona-sky');
const readerContent = reader.querySelector('.gift-reader-content');
const readerClose = reader.querySelector('.gift-reader-close');
const readerPosition = reader.querySelector('.gift-reader-position');
const readerNavigation = reader.querySelector('.gift-reader-navigation');
const readerPrevious = reader.querySelector('.gift-reader-previous');
const readerNext = reader.querySelector('.gift-reader-next');
const readerFooter = reader.querySelector('.gift-reader-footer');
const readerReturn = readerFooter.querySelector('button');
const gabiIntro = document.getElementById('gabi-intro-2026');
const pascalTemplate = document.getElementById('pascal-2026');
const gabiInterlude = document.getElementById('gabi-interlude-2026');
const gabiLanterns = document.getElementById('gabi-lanterns-2026');
const daviInterlude = document.getElementById('davi-interlude-2026');
const nosDoisInterlude = document.getElementById('nos-dois-interlude-2026');
const dedication = document.getElementById('dedication-2026');

// Coordinates on the 1536 × 1024 room photograph, aligned with existing bulbs.
const treeBulbPositions = [
  [1155, 20], [1115, 92], [1199, 166], [1026, 154], [1104, 199], [1171, 234],
  [1323, 283], [1090, 298], [1223, 359], [1012, 347], [1357, 418], [1170, 425],
  [1049, 440], [1317, 487], [955, 473], [1144, 512], [1200, 556], [903, 616],
  [1371, 635], [1038, 660], [967, 671], [1234, 702], [1139, 722],
];
treeBulbPositions.forEach(([x, y], index) => {
  const bulb = document.createElement('span');
  bulb.className = 'tree-spark';
  bulb.style.left = (100 * x / 1536) + '%';
  bulb.style.top = (100 * y / 1024) + '%';
  const pulse = 1.04 + (index % 6) * .11;
  bulb.style.setProperty('--tree-pulse', pulse + 's');
  bulb.style.setProperty('--tree-delay', -((index * .29) % pulse) + 's');
  ambientLights.append(bulb);
});

const flakePositions = [4, 11, 19, 26, 34, 43, 48, 56, 64, 72, 80, 88, 95];
flakePositions.forEach((position, index) => {
  const flake = document.createElement('span');
  const duration = 3.8 + (index % 5) * .55;
  const phase = (index * 1.37) % duration;
  flake.className = 'snow-flake';
  flake.style.setProperty('--snow-left', position + '%');
  flake.style.setProperty('--snow-duration', duration + 's');
  flake.style.setProperty('--snow-delay', -phase + 's');
  giftSnow.append(flake);
});

// Twinkling twilight stars and floating golden lanterns for Gabi's Tangled chapter.
const coronaStarSpecs = [
  [6, 10, .2, 2.8], [14, 22, .15, 3.4], [22, 8, .22, 2.5], [31, 18, .14, 3.9],
  [41, 11, .18, 3.1], [52, 7, .22, 2.7], [63, 15, .15, 3.6], [74, 9, .2, 2.9],
  [84, 19, .16, 3.5], [93, 12, .22, 2.6], [10, 38, .15, 3.8], [27, 32, .14, 3.2],
  [68, 28, .18, 3.3], [88, 34, .16, 2.9], [18, 52, .14, 4.1], [81, 48, .15, 3.7],
  [47, 24, .14, 3.6], [58, 35, .16, 3.0], [36, 46, .13, 4.0], [95, 44, .15, 3.2],
];
coronaStarSpecs.forEach(([x, y, size, pulse], index) => {
  const star = document.createElement('span');
  star.className = 'corona-star';
  star.style.left = x + '%';
  star.style.top = y + '%';
  star.style.setProperty('--star-size', size + 'rem');
  star.style.setProperty('--star-pulse', pulse + 's');
  star.style.setProperty('--star-delay', -((index * .47) % pulse) + 's');
  coronaSky.append(star);
});

const coronaLanternSpecs = [
  // Edge lanes: visible gently on Gabi's pages and in the intro night sky.
  [4, 72, .82, 21, 14, 'edge'],
  [9, 34, .66, 26, -12, 'edge'],
  [14, 84, .56, 29, 10, 'edge'],
  [86, 24, .58, 28, -10, 'edge'],
  [91, 66, .74, 23, 13, 'edge'],
  [96, 42, .86, 20, -14, 'edge'],
  // Center sky: visible in Gabi's twilight intro screen.
  [21, 22, .94, 19, 16, 'center'],
  [30, 74, .64, 25, -13, 'center'],
  [41, 16, .52, 31, 11, 'center'],
  [52, 82, .72, 24, -15, 'center'],
  [63, 20, .58, 28, 12, 'center'],
  [73, 70, .96, 18, -16, 'center'],
  [79, 36, .68, 24, 14, 'center'],
  [25, 52, .48, 33, -9, 'center'],
];
coronaLanternSpecs.forEach(([x, restY, scale, duration, sway, lane], index) => {
  const lantern = document.createElement('span');
  lantern.className = 'corona-lantern';
  lantern.dataset.lane = lane;
  if (scale < .62) {
    lantern.dataset.depth = 'far';
  }
  lantern.style.setProperty('--lantern-x', x + '%');
  lantern.style.setProperty('--lantern-rest-y', restY + '%');
  lantern.style.setProperty('--lantern-scale', String(scale));
  lantern.style.setProperty('--lantern-duration', duration + 's');
  lantern.style.setProperty('--lantern-delay', -((index * 2.9) % duration) + 's');
  lantern.style.setProperty('--lantern-sway', sway + 'px');
  const body = document.createElement('span');
  body.className = 'corona-lantern-body';
  lantern.append(body);
  coronaSky.append(lantern);
});

// Extra twilight stars, floating lanterns, and golden motes reserved for the final letter experience.
const letterStarSpecs = [
  [8, 62, .16, 3.1], [16, 74, .14, 3.7], [29, 58, .19, 2.8], [44, 66, .15, 3.5],
  [57, 60, .18, 2.9], [71, 72, .14, 3.8], [83, 64, .2, 2.6], [92, 58, .15, 3.4],
  [12, 16, .22, 2.4], [38, 19, .16, 3.3], [61, 26, .21, 2.7], [78, 14, .18, 3.0],
  [49, 41, .15, 3.6], [66, 48, .17, 2.9], [23, 81, .14, 3.9], [86, 78, .16, 3.2],
];
letterStarSpecs.forEach(([x, y, size, pulse], index) => {
  const star = document.createElement('span');
  star.className = 'corona-star';
  star.dataset.letterOnly = '';
  star.style.left = x + '%';
  star.style.top = y + '%';
  star.style.setProperty('--star-size', size + 'rem');
  star.style.setProperty('--star-pulse', pulse + 's');
  star.style.setProperty('--star-delay', -((index * .53) % pulse) + 's');
  coronaSky.append(star);
});

const letterLanternSpecs = [
  [7, 54, .98, 19, 15, 'edge'],
  [18, 30, .44, 34, -9, 'center'],
  [35, 64, .54, 29, 11, 'center'],
  [48, 42, .42, 35, -10, 'center'],
  [60, 76, .62, 25, 13, 'center'],
  [70, 28, .46, 32, -11, 'center'],
  [88, 48, .92, 21, -14, 'edge'],
  [94, 78, .58, 27, 12, 'edge'],
];
letterLanternSpecs.forEach(([x, restY, scale, duration, sway, lane], index) => {
  const lantern = document.createElement('span');
  lantern.className = 'corona-lantern';
  lantern.dataset.lane = lane;
  lantern.dataset.letterOnly = '';
  if (scale < .62) {
    lantern.dataset.depth = 'far';
  }
  lantern.style.setProperty('--lantern-x', x + '%');
  lantern.style.setProperty('--lantern-rest-y', restY + '%');
  lantern.style.setProperty('--lantern-scale', String(scale));
  lantern.style.setProperty('--lantern-duration', duration + 's');
  lantern.style.setProperty('--lantern-delay', -((index * 3.7 + 1.4) % duration) + 's');
  lantern.style.setProperty('--lantern-sway', sway + 'px');
  const body = document.createElement('span');
  body.className = 'corona-lantern-body';
  lantern.append(body);
  coronaSky.append(lantern);
});

const letterMoteSpecs = [
  [11, 82, .22, 14, 12], [19, 64, .18, 18, -10], [27, 88, .26, 15, 14], [34, 70, .17, 19, -11],
  [42, 92, .24, 16, 9], [50, 76, .2, 17, -13], [58, 86, .25, 15, 11], [66, 68, .18, 19, -9],
  [74, 90, .23, 14, 13], [82, 72, .19, 18, -12], [89, 84, .26, 15, 10], [15, 44, .16, 20, 8],
  [46, 52, .2, 17, -10], [63, 46, .18, 19, 12], [79, 50, .22, 16, -9], [93, 60, .17, 18, 11],
];
letterMoteSpecs.forEach(([x, restY, size, duration, sway], index) => {
  const mote = document.createElement('span');
  mote.className = 'corona-mote';
  mote.dataset.letterOnly = '';
  mote.style.setProperty('--mote-x', x + '%');
  mote.style.setProperty('--mote-rest-y', restY + '%');
  mote.style.setProperty('--mote-size', size + 'rem');
  mote.style.setProperty('--mote-duration', duration + 's');
  mote.style.setProperty('--mote-delay', -((index * 1.9) % duration) + 's');
  mote.style.setProperty('--mote-sway', sway + 'px');
  coronaSky.append(mote);
});

// 26 unique coordinates on the 1536 × 1024 room photo (lighting up the tree proportionally).
const progressTreePositions = [
  [885, 685], [1015, 710], [1165, 730], [1310, 695], [1395, 650],
  [945, 625], [1085, 645], [1255, 620], [1355, 575], [860, 565],
  [995, 545], [1135, 560], [1275, 520], [1375, 480], [925, 470],
  [1065, 465], [1215, 440], [1325, 395], [990, 385], [1120, 370],
  [1255, 325], [1045, 295], [1185, 265], [1095, 215], [1165, 145],
  [1142, 62],
];

const garlandLights = Array.from({ length: progressTreePositions.length }, () => {
  const light = document.createElement('li');
  const bulb = document.createElement('span');
  bulb.className = 'gift-bulb';
  light.append(bulb);
  for (let index = 0; index < 2; index++) {
    const led = document.createElement('span');
    led.className = 'gift-bulb gift-led';
    light.append(led);
  }
  giftLights.append(light);
  return light;
});

const treeLightNodes = progressTreePositions.map(([treeX, treeY], index) => {
  const treeLight = document.createElement('span');
  treeLight.style.left = (100 * treeX / 1536) + '%';
  treeLight.style.top = (100 * treeY / 1024) + '%';
  treeLight.style.setProperty('--tree-light-delay', -((index * .23) % 1.8) + 's');
  treeLights.append(treeLight);
  return treeLight;
});

const photos = [...archive.querySelectorAll('.chapter-photo')].map(entry => ({
  entry,
  chapter: entry.closest('.yearbook-chapter'),
  figure: entry.querySelector('figure'),
}));

let seenPhotos = 0;
let currentPhoto = 0;
let gabiInterludeDone = false;
let gabiLanternsDone = false;
let daviInterludeDone = false;
let nosDoisInterludeDone = false;
let fapespScratchDone = false;
let pascalStateIndex = 0;
let pascalPeekTimer = 0;
let pascalLeaveTimer = 0;
const pascalDismissedPages = new Set();
let bikePedalSteps = 0;
let dafoeRevealed = false;
let mustachePollAnswer = null;
let mustacheDodged = false;
let candleLit = false;
let houseUnlocked = false;
let movieVoteAnswer = null;
let hugCount = 0;
let letterTypingRun = 0;
let tornParts = 0;
let tearingPaper = false;
let letterOpened = false;
let ribbonDrag = null;
let readerOpener = null;
let photoSwipe = null;

function renderRoom() {
  const albumFinished = seenPhotos === photos.length;
  const albumInProgress = !albumFinished && (seenPhotos > 0 || tornParts === wrappingScraps.length);
  const chapter = albumFinished ? null : photos[currentPhoto].chapter;
  const nextChapter = chapter ? chapter.id.replace('-2026', '') : letterOpened ? 'complete' : 'envelope';
  const changedChapter = scene.dataset.chapter !== nextChapter;
  scene.dataset.chapter = nextChapter;
  sceneTitle.textContent = chapter?.dataset.title ?? (letterOpened ? 'Feliz Natal, meu amor!' : 'Para você, Gabi');
  sceneInstruction.hidden = seenPhotos !== 0;
  sceneObject.hidden = letterOpened;
  sceneObject.disabled = false;
  giftWrap.hidden = albumFinished || albumInProgress;
  giftAlbum.hidden = !albumInProgress;
  envelope.hidden = !albumFinished || letterOpened;
  completeActions.hidden = !letterOpened;
  if (albumFinished) {
    objectLabel.textContent = 'Abrir dedicatória';
  } else if (albumInProgress) {
    objectLabel.textContent = 'Continuar álbum';
  } else {
    objectLabel.textContent = tornParts ? 'Continuar desembrulho' : 'Abrir presente';
  }
  giftProgress.textContent = seenPhotos + ' de ' + photos.length + ' fotos vistas';
  archiveToggle.hidden = seenPhotos === 0;

  const litGarland = seenPhotos === photos.length
    ? garlandLights.length
    : Math.floor((seenPhotos / photos.length) * garlandLights.length);
  garlandLights.forEach((light, index) => {
    light.dataset.giftState = index < litGarland ? 'opened' : index === litGarland ? 'ready' : 'locked';
  });

  const litTree = seenPhotos === 0
    ? 0
    : seenPhotos === photos.length
      ? treeLightNodes.length
      : Math.max(1, Math.min(treeLightNodes.length - 1, Math.round((seenPhotos / photos.length) * treeLightNodes.length)));
  treeLightNodes.forEach((treeLight, index) => {
    treeLight.hidden = index >= litTree;
  });

  if (changedChapter && effectsEnabled()) {
    sceneTitle.animate(
      [
        { opacity: .3, transform: 'rotate(-2.2deg) translate3d(0, .5rem, 0)' },
        { opacity: 1, transform: 'rotate(-2.2deg) translate3d(0, 0, 0)' },
      ],
      { duration: 420, easing: 'ease-out' },
    );
  }
}

function setYearbookView(view) {
  scene.hidden = view !== 'room';
  unwrapping.hidden = view !== 'unwrapping';
  reader.hidden = view !== 'reader';
  archive.hidden = view !== 'archive';
  archiveToggle.setAttribute('aria-expanded', String(view === 'archive'));
  archiveToggle.textContent = view === 'archive' ? 'Ocultar fotos' : 'Rever fotos';
}

function mountPrint(media) {
  const mount = document.createElement('span');
  mount.className = 'album-print';
  if (media.tagName === 'IMG') {
    media.loading = 'eager';
    media.decoding = 'async';
  } else if (media.tagName === 'VIDEO') {
    media.muted = true;
    media.autoplay = true;
    media.loop = true;
    media.playsInline = true;
    media.preload = 'auto';
  }
  mount.append(media);
  return mount;
}

function burstCelebration(container, {
  symbols = ['♥', '✦'],
  colors = ['#a63c4f', '#d59a47', '#c4606f', '#e5ba73'],
  count = 12,
  originX = 50,
  originY = 55,
} = {}) {
  if (!effectsEnabled() || !container) {
    return;
  }
  for (let i = 0; i < count; i++) {
    const particle = document.createElement('span');
    particle.className = 'confetti-particle';
    particle.textContent = symbols[i % symbols.length];
    const spreadX = (Math.random() - .5) * 150;
    const liftY = -(55 + Math.random() * 85);
    const rot = (Math.random() - .5) * 90;
    particle.style.setProperty('--cx', (originX + (Math.random() - .5) * 26) + '%');
    particle.style.setProperty('--cy', (originY + (Math.random() - .5) * 14) + '%');
    particle.style.setProperty('--cc', colors[i % colors.length]);
    particle.style.setProperty('--cs', (.75 + Math.random() * .55).toFixed(2) + 'rem');
    particle.style.setProperty('--cd', (.95 + Math.random() * .55).toFixed(2) + 's');
    particle.style.setProperty('--cdelay', (i * .035).toFixed(2) + 's');
    particle.style.setProperty('--cdx', Math.round(spreadX) + 'px');
    particle.style.setProperty('--cdy', Math.round(liftY) + 'px');
    particle.style.setProperty('--cr', Math.round(rot) + 'deg');
    container.append(particle);
    setTimeout(() => particle.remove(), 1800);
  }
}

function attachScratchInteraction(mount, printColumn) {
  const image = mount.querySelector('img');
  if (fapespScratchDone || !image) {
    reader.dataset.scratchDone = '';
    return;
  }
  delete reader.dataset.scratchDone;

  const frame = document.createElement('div');
  frame.className = 'scratch-frame';
  image.replaceWith(frame);
  frame.append(image);

  const canvas = document.createElement('canvas');
  canvas.className = 'scratch-canvas';
  canvas.setAttribute('aria-label', 'Raspadinha dourada: passe o dedo para revelar a foto');
  frame.append(canvas);

  const badge = document.createElement('span');
  badge.className = 'scratch-badge';
  badge.setAttribute('aria-hidden', 'true');
  badge.textContent = 'Raspe com o dedo ✨';
  frame.append(badge);

  const celebration = document.createElement('div');
  celebration.className = 'game-celebration';
  celebration.setAttribute('aria-hidden', 'true');
  frame.append(celebration);

  const revealBtn = document.createElement('button');
  revealBtn.className = 'scratch-reveal-all';
  revealBtn.type = 'button';
  revealBtn.textContent = 'Revelar tudo';
  printColumn.append(revealBtn);

  let ctx = null;
  let scratching = false;
  let lastPoint = null;
  let hasStartedScratch = false;
  let resizeObserver = null;
  const gridCols = 16;
  const gridRows = 16;
  const clearedGrid = new Uint8Array(gridCols * gridRows);
  let clearedCount = 0;

  function revealScratch() {
    if (fapespScratchDone) {
      return;
    }
    fapespScratchDone = true;
    resizeObserver?.disconnect();
    frame.setAttribute('data-revealed', '');
    reader.dataset.scratchDone = '';
    revealBtn.hidden = true;
    burstCelebration(celebration, {
      symbols: ['✦', '★', '♥'],
      colors: ['#d49c3d', '#f0c97a', '#b6495c', '#e6b85c'],
      count: 14,
      originX: 50,
      originY: 48,
    });
  }

  function paintGoldFoil() {
    if (fapespScratchDone || hasStartedScratch || !frame.isConnected) {
      return;
    }
    const rect = frame.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width === targetW && canvas.height === targetH && ctx) {
      return;
    }
    canvas.width = targetW;
    canvas.height = targetH;
    ctx = canvas.getContext('2d');
    if (!ctx) {
      revealScratch();
      return;
    }
    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c89b4b');
    grad.addColorStop(.28, '#edd08d');
    grad.addColorStop(.52, '#c59343');
    grad.addColorStop(.78, '#f2d99b');
    grad.addColorStop(1, '#b68335');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle brushed diagonal metallic sheen + gold-leaf speckles
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.42);
    ctx.fillStyle = 'rgba(255, 248, 224, 0.14)';
    const span = w + h;
    for (let x = -span; x < span; x += Math.round(22 * dpr)) {
      ctx.fillRect(x, -span, Math.max(1.5, Math.round(5 * dpr)), span * 2);
    }
    ctx.restore();
    for (let i = 0; i < 120; i++) {
      const sx = (i * 73.1 % 1) * w;
      const sy = (i * 41.7 % 1) * h;
      ctx.fillStyle = i % 2 ? 'rgba(255,250,230,0.34)' : 'rgba(110,70,18,0.16)';
      ctx.fillRect(sx, sy, Math.max(1.5, 2 * dpr), Math.max(1.5, 2 * dpr));
    }

    // Inner delicate vintage frame
    const pad = Math.round(11 * dpr);
    ctx.strokeStyle = 'rgba(92, 54, 15, 0.34)';
    ctx.lineWidth = Math.max(1, Math.round(1.2 * dpr));
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    // Handwritten-style invitation text
    ctx.fillStyle = '#472a10';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleSize = Math.max(13, Math.round(Math.min(w * .085, 22 * dpr)));
    ctx.font = 'italic ' + titleSize + 'px Baskervville, Georgia, serif';
    ctx.fillText('Uma conquista', w / 2, h * .41);
    ctx.fillText('gigante de 2026…', w / 2, h * .41 + titleSize * 1.32);

    ctx.fillStyle = 'rgba(71, 42, 16, 0.72)';
    const starSize = Math.max(12, Math.round(16 * dpr));
    ctx.font = starSize + 'px Georgia, serif';
    ctx.fillText('✦', w / 2, h * .28);
  }

  function getPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function markCoverage(px, py, radius) {
    const cellW = canvas.width / gridCols;
    const cellH = canvas.height / gridRows;
    const minC = Math.max(0, Math.floor((px - radius) / cellW));
    const maxC = Math.min(gridCols - 1, Math.floor((px + radius) / cellW));
    const minR = Math.max(0, Math.floor((py - radius) / cellH));
    const maxR = Math.min(gridRows - 1, Math.floor((py + radius) / cellH));
    const r2 = radius * radius;
    for (let r = minR; r <= maxR; r++) {
      const cy = (r + .5) * cellH;
      for (let c = minC; c <= maxC; c++) {
        const idx = r * gridCols + c;
        if (clearedGrid[idx]) continue;
        const cx = (c + .5) * cellW;
        if ((cx - px) * (cx - px) + (cy - py) * (cy - py) <= r2) {
          clearedGrid[idx] = 1;
          clearedCount += 1;
        }
      }
    }
    if (clearedCount / (gridCols * gridRows) >= .42) {
      revealScratch();
    }
  }

  function eraseSegment(from, to) {
    if (!ctx) {
      return;
    }
    const radius = Math.max(20, Math.round(Math.min(canvas.width, canvas.height) * .125));
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = radius * 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(to.x, to.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / (radius * .6)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      markCoverage(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, radius);
      if (fapespScratchDone) break;
    }
  }

  canvas.addEventListener('pointerdown', event => {
    if (fapespScratchDone || (!event.isPrimary && event.pointerType !== 'mouse')) {
      return;
    }
    if (!ctx) {
      paintGoldFoil();
    }
    scratching = true;
    hasStartedScratch = true;
    resizeObserver?.disconnect();
    frame.setAttribute('data-scratching', '');
    canvas.setPointerCapture(event.pointerId);
    const point = getPoint(event);
    lastPoint = point;
    eraseSegment(point, point);
  });

  canvas.addEventListener('pointermove', event => {
    if (!scratching || fapespScratchDone) {
      return;
    }
    const point = getPoint(event);
    eraseSegment(lastPoint ?? point, point);
    lastPoint = point;
  });

  const endScratch = () => {
    if (!scratching) {
      return;
    }
    scratching = false;
    lastPoint = null;
  };
  canvas.addEventListener('pointerup', endScratch);
  canvas.addEventListener('pointercancel', endScratch);
  revealBtn.addEventListener('click', revealScratch);

  const schedulePaint = () => {
    requestAnimationFrame(() => {
      if (frame.isConnected) {
        paintGoldFoil();
      }
    });
  };
  schedulePaint();
  if (!image.complete) {
    image.addEventListener('load', schedulePaint, { once: true });
  }
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(schedulePaint);
    resizeObserver.observe(frame);
  }
}

const pascalStates = [
  { id: 'verde', label: 'Verde', colors: ['#6ea858', '#96cf7a', '#e3b24c', '#c8e3a8'] },
  { id: 'lilas', label: 'Lilás', colors: ['#a87cc7', '#cfa7ea', '#e3b24c', '#e6d4f4'] },
  { id: 'dourado', label: 'Dourado', colors: ['#e3b24c', '#f5ce74', '#fff0b8', '#c98e2a'] },
  { id: 'rosa', label: 'Rosa', colors: ['#df84a1', '#f5b0c7', '#e8c06e', '#fad9e4'] },
];

// Fourth-wall Pascal peeks from the edges of the screen across the album.
const pascalSpots = new Map([
  [4, 'right'],
  [12, 'left'],
  [22, 'right'],
  [30, 'left'],
  [38, 'right'],
  [47, 'left'],
]);

const pascalRoamer = pascalTemplate.content.firstElementChild.cloneNode(true);
const pascalBurst = pascalRoamer.querySelector('.pascal-burst');
let pascalLeaving = false;
reader.append(pascalRoamer);

function hidePascalRoamer() {
  clearTimeout(pascalPeekTimer);
  clearTimeout(pascalLeaveTimer);
  pascalLeaving = false;
  pascalRoamer.hidden = true;
  pascalRoamer.removeAttribute('data-visible');
  pascalRoamer.classList.remove('is-hopping');
}

function schedulePascalRoamer(pageNumber) {
  hidePascalRoamer();
  const edge = pascalSpots.get(pageNumber);
  if (!edge || pascalDismissedPages.has(pageNumber)) {
    return;
  }
  pascalRoamer.dataset.edge = edge;
  pascalRoamer.dataset.color = pascalStates[pascalStateIndex].id;
  pascalRoamer.setAttribute('aria-label', 'Pascal espiando no canto da tela: toque para mudar de cor');
  pascalPeekTimer = setTimeout(() => {
    if (reader.hidden || Number(reader.dataset.page) !== pageNumber) {
      return;
    }
    pascalRoamer.hidden = false;
    void pascalRoamer.offsetWidth;
    requestAnimationFrame(() => {
      if (!pascalRoamer.hidden && Number(reader.dataset.page) === pageNumber) {
        pascalRoamer.setAttribute('data-visible', '');
      }
    });
  }, 900);
}

pascalRoamer.addEventListener('click', () => {
  if (pascalLeaving || pascalRoamer.hidden) {
    return;
  }
  pascalLeaving = true;
  const pageNumber = Number(reader.dataset.page);
  if (pageNumber) {
    pascalDismissedPages.add(pageNumber);
  }
  pascalStateIndex = (pascalStateIndex + 1) % pascalStates.length;
  const next = pascalStates[pascalStateIndex];
  pascalRoamer.dataset.color = next.id;
  pascalRoamer.classList.remove('is-hopping');
  void pascalRoamer.offsetWidth;
  pascalRoamer.classList.add('is-hopping');
  burstCelebration(pascalBurst, {
    symbols: ['✦', '♥', '✿'],
    colors: next.colors,
    count: 12,
    originX: 50,
    originY: 45,
  });
  pascalLeaveTimer = setTimeout(() => {
    pascalRoamer.removeAttribute('data-visible');
    pascalLeaveTimer = setTimeout(() => {
      pascalRoamer.hidden = true;
      pascalRoamer.classList.remove('is-hopping');
      pascalLeaving = false;
    }, 460);
  }, 620);
});

const bikeMilestones = [
  { km: 0, label: 'Pedalar! 🚴', note: 'Toque para ajudar o Davi a completar os 100 km.' },
  { km: 25, label: 'Pedalar mais! 🚴', note: '25 km… aquecimento tranquilo ainda!' },
  { km: 50, label: 'Força na perna! 🚴', note: '50 km! Metade do caminho, já tá puxado kkkk' },
  { km: 75, label: 'Reta final! 🚴', note: '75 km! Tá quase lá, só pensando na beijoca!' },
  { km: 100, label: '100 km completos! 🏆', note: 'Conseguiu!! 100 km pagos — agora merece uma beijoca 💋❤️' },
];

function createBikeMeter() {
  const box = document.createElement('div');
  box.className = 'mini-widget bike-widget';

  const track = document.createElement('div');
  track.className = 'bike-track';
  const fill = document.createElement('div');
  fill.className = 'bike-fill';
  const kmText = document.createElement('span');
  kmText.className = 'bike-km';
  track.append(fill);

  const row = document.createElement('div');
  row.className = 'bike-row';
  const btn = document.createElement('button');
  btn.className = 'mustache-poll-option bike-btn';
  btn.type = 'button';
  row.append(btn, kmText);

  const status = document.createElement('p');
  status.className = 'mustache-poll-reply';
  status.setAttribute('role', 'status');

  const celebration = document.createElement('div');
  celebration.className = 'game-celebration';
  celebration.setAttribute('aria-hidden', 'true');
  box.append(track, row, status, celebration);

  function renderBike() {
    const state = bikeMilestones[bikePedalSteps];
    fill.style.width = state.km + '%';
    kmText.textContent = state.km + ' / 100 km';
    btn.textContent = state.label;
    btn.disabled = bikePedalSteps === bikeMilestones.length - 1;
    btn.toggleAttribute('data-selected', bikePedalSteps === bikeMilestones.length - 1);
    status.textContent = state.note;
  }

  btn.addEventListener('click', () => {
    if (bikePedalSteps >= bikeMilestones.length - 1) return;
    bikePedalSteps += 1;
    renderBike();
    if (bikePedalSteps === bikeMilestones.length - 1) {
      burstCelebration(celebration, {
        symbols: ['✦', '♥', '🏆'],
        colors: ['#3d5c40', '#d49c3d', '#a63c4f', '#6b8e5e'],
        count: 14,
        originX: 50,
        originY: 40,
      });
    }
  });

  renderBike();
  return box;
}

const dafoeOptions = [
  { id: 'papa', label: 'O Papa', correct: false, reply: 'Quase! Fui em Fátima, mas não cheguei tão perto assim 😂' },
  { id: 'dafoe', label: 'Willem Dafoe', correct: true, reply: 'ACERTOU! O próprio Duende Verde no busão na Europa 😂🎬' },
  { id: 'neymar', label: 'O Neymar', correct: false, reply: 'Hahaha não, esse parceiro aí é das telonas! 😂' },
];

function createDafoeQuiz(mount) {
  const box = document.createElement('div');
  box.className = 'mini-widget dafoe-quiz';

  const title = document.createElement('p');
  title.className = 'mustache-poll-title';
  title.textContent = 'Adivinha quem o Davi encontrou na Europa 👀';

  const optionsWrap = document.createElement('div');
  optionsWrap.className = 'mustache-poll-options';
  optionsWrap.setAttribute('role', 'group');
  optionsWrap.setAttribute('aria-label', 'Adivinhe quem está na foto');

  const reply = document.createElement('p');
  reply.className = 'mustache-poll-reply';
  reply.setAttribute('role', 'status');

  const celebration = document.createElement('div');
  celebration.className = 'game-celebration';
  celebration.setAttribute('aria-hidden', 'true');
  mount.append(celebration);

  if (dafoeRevealed) {
    reader.dataset.dafoeRevealed = '';
    reply.textContent = dafoeOptions[1].reply;
  }

  const buttons = dafoeOptions.map(option => {
    const btn = document.createElement('button');
    btn.className = 'mustache-poll-option';
    btn.type = 'button';
    btn.textContent = option.label;
    if (dafoeRevealed && option.correct) {
      btn.setAttribute('data-selected', '');
    }
    btn.addEventListener('click', () => {
      for (const other of buttons) {
        other.removeAttribute('data-selected');
      }
      btn.setAttribute('data-selected', '');
      reply.textContent = option.reply;
      if (option.correct && !dafoeRevealed) {
        dafoeRevealed = true;
        reader.dataset.dafoeRevealed = '';
        burstCelebration(celebration, {
          symbols: ['✦', '★', '🎬'],
          colors: ['#3d5c40', '#d49c3d', '#e6b85c', '#5b7e5f'],
          count: 14,
          originX: 50,
          originY: 45,
        });
      }
    });
    optionsWrap.append(btn);
    return btn;
  });

  mount.addEventListener('click', () => {
    if (!dafoeRevealed) {
      dafoeRevealed = true;
      reader.dataset.dafoeRevealed = '';
      buttons[1].setAttribute('data-selected', '');
      reply.textContent = dafoeOptions[1].reply;
    }
  });

  box.append(title, optionsWrap, reply);
  return box;
}

function attachHouseKeyInteraction(group, captionColumn) {
  const box = document.createElement('div');
  box.className = 'mini-widget house-key-widget';

  const btn = document.createElement('button');
  btn.className = 'house-key-btn';
  btn.type = 'button';
  btn.innerHTML = '<span class="house-key-icon" aria-hidden="true">🔑</span><span class="house-key-text">Girar a chave da casa nova</span>';

  const note = document.createElement('p');
  note.className = 'mustache-poll-reply';
  note.setAttribute('role', 'status');

  const celebration = document.createElement('div');
  celebration.className = 'game-celebration';
  celebration.setAttribute('aria-hidden', 'true');
  group.append(celebration);

  function syncHouse(animate = false) {
    if (houseUnlocked) {
      reader.dataset.houseUnlocked = '';
      btn.hidden = true;
      note.textContent = 'Porta destrancada! Nosso lar, nosso maior passo juntos ❤️🏡';
      if (animate) {
        burstCelebration(celebration, {
          symbols: ['♥', '✦', '🏡', '🔑'],
          colors: ['#d49c3d', '#a63c4f', '#f0c97a', '#662d37'],
          count: 18,
          originX: 50,
          originY: 48,
        });
      }
    } else {
      delete reader.dataset.houseUnlocked;
      btn.hidden = false;
      note.textContent = 'Toque na chave para revelar a maior conquista de 2026';
    }
  }

  btn.addEventListener('click', () => {
    if (houseUnlocked) return;
    btn.classList.add('is-turning');
    setTimeout(() => {
      houseUnlocked = true;
      syncHouse(true);
    }, 340);
  });

  syncHouse(false);
  box.append(btn, note);
  captionColumn.append(box);
}

const movieVoteOptions = [
  { id: 'odisseia', label: 'Odisseia', reply: 'Épico demais! Pipoca e você do lado = noite perfeita 🍿❤️' },
  { id: 'vingadores', label: 'Vingadores', reply: 'Clássico absoluto! A gente nunca erra nessa maratona 🎬✨' },
  { id: 'aranha', label: 'Homem-Aranha', reply: 'Credo kkkkkk mas com você até esse valeu a pena 😂❤️' },
];

function createMovieVote() {
  const box = document.createElement('div');
  box.className = 'mini-widget';

  const title = document.createElement('p');
  title.className = 'mustache-poll-title';
  title.textContent = 'Qual foi o melhor da maratona? 🍿';

  const optionsWrap = document.createElement('div');
  optionsWrap.className = 'mustache-poll-options';
  optionsWrap.setAttribute('role', 'group');
  optionsWrap.setAttribute('aria-label', 'Melhor filme da maratona');

  const reply = document.createElement('p');
  reply.className = 'mustache-poll-reply';
  reply.setAttribute('role', 'status');

  const buttons = movieVoteOptions.map(option => {
    const btn = document.createElement('button');
    btn.className = 'mustache-poll-option';
    btn.type = 'button';
    btn.textContent = option.label;
    if (movieVoteAnswer === option.id) {
      btn.setAttribute('data-selected', '');
      reply.textContent = option.reply;
    }
    btn.addEventListener('click', () => {
      movieVoteAnswer = option.id;
      for (const other of buttons) {
        other.removeAttribute('data-selected');
      }
      btn.setAttribute('data-selected', '');
      reply.textContent = option.reply;
    });
    optionsWrap.append(btn);
    return btn;
  });

  box.append(title, optionsWrap, reply);
  return box;
}

const hugMessages = [
  'Toque para mandar um abraço apertado 🤗',
  '1 abraço apertado registrado! 🤗❤️',
  '2 abraços! Mais apertado ainda ❤️',
  '3 abraços! Não quero soltar mais 🥰',
];

function createHugCounter(mount) {
  const box = document.createElement('div');
  box.className = 'mini-widget hug-widget';

  const btn = document.createElement('button');
  btn.className = 'mustache-poll-option hug-btn';
  btn.type = 'button';
  btn.textContent = 'Mandar abraço apertado 🤗❤️';

  const reply = document.createElement('p');
  reply.className = 'mustache-poll-reply';
  reply.setAttribute('role', 'status');

  const celebration = document.createElement('div');
  celebration.className = 'game-celebration';
  celebration.setAttribute('aria-hidden', 'true');
  mount.append(celebration);

  function renderHug() {
    reply.textContent = hugCount < hugMessages.length
      ? hugMessages[hugCount]
      : hugCount + ' abraços — abraço infinito desbloqueado! ❤️✨';
  }

  btn.addEventListener('click', () => {
    hugCount += 1;
    renderHug();
    burstCelebration(celebration, {
      symbols: ['♥', '♡', '✦'],
      colors: ['#a63c4f', '#cf5c6e', '#d99e48', '#f0c97a'],
      count: 10,
      originX: 50,
      originY: 60,
    });
  });

  renderHug();
  box.append(btn, reply);
  return box;
}

const mustachePollOptions = [
  { id: 'gala', label: '10/10, galã demais', reply: 'Sabia que você tinha ótimo gosto, vidoca! 😂❤️' },
  { id: 'estiloso', label: 'Ficou estiloso, vai', reply: 'Prometeu pouco e entregou charme, né? Kkkkk 😘' },
  { id: 'sem', label: 'Prefiro sem, te amo', reply: 'Tá bom, tá bom… por você eu passo a gilete! Te amo 😂❤️' },
];

function createMustachePoll() {
  const poll = document.createElement('div');
  poll.className = 'mustache-poll';

  const title = document.createElement('p');
  title.className = 'mustache-poll-title';
  title.textContent = 'Nota sincera pro meu bigode de 2026:';

  const optionsWrap = document.createElement('div');
  optionsWrap.className = 'mustache-poll-options';
  optionsWrap.setAttribute('role', 'group');
  optionsWrap.setAttribute('aria-label', 'Votação do bigode');

  const reply = document.createElement('p');
  reply.className = 'mustache-poll-reply';
  reply.setAttribute('role', 'status');

  const buttons = mustachePollOptions.map(option => {
    const btn = document.createElement('button');
    btn.className = 'mustache-poll-option';
    btn.type = 'button';
    btn.dataset.choice = option.id;
    btn.textContent = option.label;
    if (mustachePollAnswer === option.id) {
      btn.setAttribute('data-selected', '');
      reply.textContent = option.reply;
    }
    btn.addEventListener('click', () => {
      if (option.id === 'sem' && !mustacheDodged && mustachePollAnswer !== 'sem') {
        mustacheDodged = true;
        btn.setAttribute('data-dodged', '');
        btn.textContent = 'Tem certeza? 👀';
        reply.textContent = 'Ei! Calma aí, pensa direito… 😂';
        return;
      }
      mustachePollAnswer = option.id;
      for (const other of buttons) {
        other.removeAttribute('data-selected');
        other.removeAttribute('data-dodged');
      }
      if (option.id === 'sem') {
        btn.textContent = option.label;
      }
      btn.setAttribute('data-selected', '');
      reply.textContent = option.reply;
    });
    optionsWrap.append(btn);
    return btn;
  });

  poll.append(title, optionsWrap, reply);
  return poll;
}

function attachCandleInteraction(mount, printColumn) {
  const image = mount.querySelector('img');
  if (!image) {
    return;
  }
  const frame = document.createElement('div');
  frame.className = 'candle-frame';
  frame.dataset.lit = String(candleLit);
  image.replaceWith(frame);
  frame.append(image);

  const glow = document.createElement('span');
  glow.className = 'candle-glow';
  glow.setAttribute('aria-hidden', 'true');

  const burst = document.createElement('span');
  burst.className = 'candle-burst';
  burst.setAttribute('aria-hidden', 'true');

  const trigger = document.createElement('button');
  trigger.className = 'candle-trigger';
  trigger.type = 'button';
  trigger.setAttribute('aria-label', 'Toque na chama para iluminar nossa foto');
  trigger.disabled = candleLit;
  trigger.tabIndex = candleLit ? -1 : 0;
  if (candleLit) {
    trigger.setAttribute('aria-hidden', 'true');
  }

  const celebration = document.createElement('div');
  celebration.className = 'game-celebration';
  celebration.setAttribute('aria-hidden', 'true');

  frame.append(glow, burst, trigger, celebration);

  const note = document.createElement('p');
  note.className = 'candle-note';
  note.setAttribute('role', 'status');
  note.textContent = 'Toque na chama para iluminar nossa foto';
  note.hidden = candleLit;
  printColumn.append(note);

  if (candleLit) {
    reader.dataset.candleLit = '';
  } else {
    delete reader.dataset.candleLit;
  }

  const lightCandle = () => {
    if (candleLit) {
      return;
    }
    candleLit = true;
    frame.dataset.lit = 'true';
    frame.setAttribute('data-just-lit', '');
    reader.dataset.candleLit = '';
    trigger.disabled = true;
    trigger.tabIndex = -1;
    trigger.setAttribute('aria-hidden', 'true');
    note.hidden = true;
    burstCelebration(celebration, {
      symbols: ['✦', '·', '✧'],
      colors: ['#fff2ba', '#ffd16d', '#ffb44a', '#ffe79e'],
      count: 14,
      originX: 61,
      originY: 78,
    });
  };

  frame.addEventListener('click', lightCandle);
}

function showPhoto(index) {
  currentPhoto = index;
  seenPhotos = Math.max(seenPhotos, index + 1);
  const { entry, chapter, figure } = photos[index];
  const interaction = entry.dataset.interaction || '';
  const print = document.createElement('figure');
  const prints = [...figure.querySelectorAll('img, video')].map(media => mountPrint(media.cloneNode(true)));
  let printContainer = print;
  if (interaction === 'scratch' || interaction === 'candle') {
    const printColumn = document.createElement('div');
    printColumn.className = 'print-column';
    printColumn.append(...prints);
    print.append(printColumn);
    printContainer = printColumn;
  } else if (prints.length > 1) {
    const group = document.createElement('div');
    group.className = 'photo-group';
    group.append(...prints);
    print.append(group);
  } else {
    print.append(...prints);
  }

  const caption = figure.querySelector('figcaption');
  let captionColumn = null;
  const usesCaptionColumn = ['mustache-poll', 'bike-meter', 'dafoe-quiz', 'house-key', 'movie-vote', 'hug-counter'].includes(interaction);
  if (usesCaptionColumn) {
    captionColumn = document.createElement('div');
    captionColumn.className = 'caption-column';
    if (caption) {
      captionColumn.append(caption.cloneNode(true));
    }
    if (interaction === 'mustache-poll') {
      captionColumn.append(createMustachePoll());
    } else if (interaction === 'bike-meter') {
      captionColumn.append(createBikeMeter());
    } else if (interaction === 'movie-vote') {
      captionColumn.append(createMovieVote());
    }
    print.append(captionColumn);
  } else if (caption) {
    print.append(caption.cloneNode(true));
  }

  entry.hidden = false;
  chapter.hidden = false;
  const isLast = index === photos.length - 1;
  const previousFocused = document.activeElement === readerPrevious;

  reader.dataset.kind = isLast ? 'last-photo' : 'photo';
  reader.dataset.chapter = chapter.id.replace('-2026', '');
  reader.dataset.page = index + 1;
  reader.dataset.layout = index % 2 ? 'reverse' : 'normal';
  if (interaction) {
    reader.dataset.interaction = interaction;
  } else {
    delete reader.dataset.interaction;
  }
  delete reader.dataset.scratchDone;
  delete reader.dataset.candleLit;
  delete reader.dataset.dafoeRevealed;
  delete reader.dataset.houseUnlocked;
  readerTitle.textContent = chapter.querySelector('h3').textContent;
  readerPosition.textContent = 'Página ' + (index + 1) + ' de ' + photos.length;
  readerPosition.hidden = false;
  readerNavigation.hidden = false;
  readerFooter.hidden = true;
  readerPrevious.hidden = false;
  readerPrevious.disabled = index === 0;
  readerPrevious.textContent = 'Anterior';
  readerNext.textContent = isLast ? 'Ver envelope' : 'Próxima foto';
  for (const video of readerContent.querySelectorAll('video')) {
    video.pause();
  }
  readerContent.replaceChildren(print);
  for (const video of readerContent.querySelectorAll('video')) {
    video.play().catch(() => {});
  }
  if (interaction === 'scratch') {
    attachScratchInteraction(prints[0], printContainer);
  } else if (interaction === 'candle') {
    attachCandleInteraction(prints[0], printContainer);
  } else if (interaction === 'dafoe-quiz' && captionColumn) {
    captionColumn.append(createDafoeQuiz(prints[0]));
  } else if (interaction === 'house-key' && captionColumn) {
    attachHouseKeyInteraction(print.querySelector('.photo-group'), captionColumn);
  } else if (interaction === 'hug-counter' && captionColumn) {
    captionColumn.append(createHugCounter(prints[0]));
  }
  schedulePascalRoamer(index + 1);
  preloadUpcomingPhotos(index, 2);
  window.scrollTo(0, 0);
  renderRoom();
  if (chapter.id === 'nos-dois-2026' && letterTrack.preload !== 'auto') {
    letterTrack.preload = 'auto';
  }
  setYearbookChapterTrack(chapterTracks.get(chapter.id) ?? yearbookTrack);

  if (readerPrevious.disabled && previousFocused) {
    readerNext.focus();
  }
}

function openAlbum() {
  readerOpener = sceneObject;
  readerClose.textContent = 'Voltar à sala';
  setYearbookView('reader');
  if (seenPhotos === 0 && photos[0].chapter.id === 'gabi-2026') {
    reader.dataset.kind = 'gabi-intro';
    reader.dataset.chapter = 'gabi';
    delete reader.dataset.interaction;
    delete reader.dataset.scratchDone;
    delete reader.dataset.candleLit;
    delete reader.dataset.dafoeRevealed;
    delete reader.dataset.houseUnlocked;
    readerTitle.textContent = 'Gabi';
    readerPosition.hidden = true;
    readerNavigation.hidden = false;
    readerPrevious.hidden = true;
    readerFooter.hidden = true;
    readerNext.textContent = 'Ver primeira foto';
    readerContent.replaceChildren(gabiIntro.content.cloneNode(true));
    hidePascalRoamer();
    window.scrollTo(0, 0);
    setYearbookChapterTrack(gabiTrack);
  } else {
    showPhoto(currentPhoto);
  }
  readerTitle.focus({ preventScroll: true });
}

function openDedication(opener) {
  const letter = dedication.content.cloneNode(true);
  const lastPhoto = [...photos].reverse().find(photo => photo.figure.querySelector('img'))?.figure.querySelector('img');
  if (lastPhoto) {
    const print = mountPrint(lastPhoto.cloneNode(true));
    print.classList.add('letter-photo');
    letter.querySelector('.dedication-closing').append(print);
  }
  const backLabel = opener === archiveLetter ? 'Voltar às fotos' : 'Voltar à sala';
  readerOpener = opener;
  reader.dataset.kind = 'letter';
  delete reader.dataset.chapter;
  delete reader.dataset.page;
  delete reader.dataset.layout;
  delete reader.dataset.interaction;
  delete reader.dataset.scratchDone;
  delete reader.dataset.candleLit;
  delete reader.dataset.dafoeRevealed;
  delete reader.dataset.houseUnlocked;
  readerTitle.textContent = 'Para você, Gabi';
  readerClose.textContent = backLabel;
  readerPosition.hidden = true;
  readerNavigation.hidden = true;
  readerReturn.textContent = backLabel;
  readerContent.replaceChildren(letter);
  hidePascalRoamer();
  setYearbookView('reader');
  startLetterTrack();
  window.scrollTo(0, 0);
  readerTitle.focus({ preventScroll: true });

  const root = readerContent.querySelector('.yearbook-dedication');
  const prelude = root.querySelector('.dedication-prelude');
  const letterShell = root.querySelector('.dedication-letter-shell');
  const paper = root.querySelector('.dedication-paper');
  const paragraphs = [...root.querySelectorAll('.dedication-body p')];
  const skipBtn = root.querySelector('.dedication-skip-typing');
  const celebration = root.querySelector('.dedication-celebration');
  const fullTexts = paragraphs.map(p => p.textContent);
  const runId = ++letterTypingRun;

  if (!effectsEnabled()) {
    prelude.hidden = true;
    letterShell.hidden = false;
    root.dataset.stage = 'done';
    root.dataset.typing = 'done';
    reader.dataset.letterStage = 'done';
    readerFooter.hidden = false;
    return;
  }

  let stage = 'prelude';
  let releasePrelude = null;

  const isActive = () => letterTypingRun === runId && root.isConnected && !reader.hidden;

  function setStage(nextStage) {
    stage = nextStage;
    root.dataset.stage = nextStage;
    reader.dataset.letterStage = nextStage;
  }

  function finishTypingImmediately() {
    if (stage === 'done') return;
    letterTypingRun += 1;
    releasePrelude?.();
    prelude.hidden = true;
    letterShell.hidden = false;
    paragraphs.forEach((p, idx) => {
      p.textContent = fullTexts[idx];
      p.classList.remove('is-typing');
    });
    setStage('done');
    root.dataset.typing = 'done';
    readerFooter.hidden = false;
    skipBtn.hidden = true;
  }

  setStage('prelude');
  root.dataset.typing = 'active';
  prelude.hidden = false;
  letterShell.hidden = true;
  readerFooter.hidden = true;
  paragraphs.forEach(p => { p.textContent = ''; });
  skipBtn.textContent = 'Abrir carta';
  skipBtn.hidden = true;

  skipBtn.addEventListener('click', () => {
    if (stage === 'prelude' || stage === 'swell') {
      releasePrelude?.();
    } else {
      finishTypingImmediately();
    }
  });
  paper.addEventListener('click', () => {
    if (stage === 'open') {
      finishTypingImmediately();
    }
  });

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  function waitForLightsPrelude() {
    return new Promise(resolve => {
      const startedAt = performance.now();
      let settled = false;
      let pollId = 0;

      const complete = shouldContinue => {
        if (settled) return;
        settled = true;
        clearInterval(pollId);
        releasePrelude = null;
        resolve(shouldContinue);
      };

      releasePrelude = () => complete(true);

      const tick = () => {
        if (!isActive()) {
          complete(false);
          return;
        }
        const elapsed = performance.now() - startedAt;
        if (elapsed >= 2800 && skipBtn.hidden && (stage === 'prelude' || stage === 'swell')) {
          skipBtn.hidden = false;
        }
        const audioSynced = yearbookMusicEnabled
          && !letterTrack.paused
          && letterTrack.currentTime >= letterTrackStartSec - .5
          && letterTrack.currentTime < letterTrackOpenSec + 4;

        if (stage === 'prelude') {
          const shouldSwell = audioSynced
            ? letterTrack.currentTime >= letterTrackSwellSec
            : elapsed >= 4500;
          if (shouldSwell) {
            setStage('swell');
          }
        }

        const shouldOpen = (audioSynced
          ? letterTrack.currentTime >= letterTrackOpenSec
          : elapsed >= 7600) || elapsed >= 11500;
        if (shouldOpen) {
          complete(true);
        }
      };

      pollId = setInterval(tick, 50);
      tick();
    });
  }

  (async () => {
    const readyToOpen = await waitForLightsPrelude();
    if (!readyToOpen || !isActive()) return;

    prelude.hidden = true;
    letterShell.hidden = false;
    setStage('open');
    readerFooter.hidden = false;
    skipBtn.textContent = 'Mostrar carta inteira';
    skipBtn.hidden = false;

    await wait(880);
    for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
      if (!isActive()) return;
      const p = paragraphs[pIdx];
      const isClimax = p.classList.contains('dedication-climax');
      const chars = [...fullTexts[pIdx]];
      let afterEllipsis = false;
      p.classList.add('is-typing');
      for (let c = 0; c < chars.length; c++) {
        if (!isActive()) return;
        const ch = chars[c];
        p.textContent += ch;
        let pause;
        if (isClimax && ch === '…') {
          afterEllipsis = true;
          pause = 950;
        } else if (/[.!?…]/.test(ch)) {
          pause = 340;
        } else if (/[,;—]/.test(ch)) {
          pause = 175;
        } else {
          pause = isClimax && afterEllipsis ? 58 : 40;
        }
        await wait(pause);
      }
      p.classList.remove('is-typing');
      if (pIdx < paragraphs.length - 1) {
        const nextIsClimax = paragraphs[pIdx + 1].classList.contains('dedication-climax');
        await wait(nextIsClimax ? 900 : 540);
      }
    }

    await wait(620);
    if (isActive()) {
      setStage('done');
      root.dataset.typing = 'done';
      skipBtn.hidden = true;
      burstCelebration(celebration, {
        symbols: ['✦', '✧', '♥'],
        colors: ['#fff2ba', '#f7cf72', '#e8aa46', '#d87e91'],
        count: 14,
        originX: 50,
        originY: 78,
      });
    }
  })();
}

function closeReader() {
  if (reader.hidden) {
    return;
  }
  hidePascalRoamer();
  letterTypingRun += 1;
  delete reader.dataset.letterStage;
  const previousChapter = scene.dataset.chapter;
  setYearbookChapterTrack(yearbookTrack);
  for (const video of readerContent.querySelectorAll('video')) {
    video.pause();
  }
  readerContent.replaceChildren();
  renderRoom();
  if (readerOpener === archiveLetter) {
    setYearbookView('archive');
    archiveLetter.focus();
  } else {
    setYearbookView('room');
    window.scrollTo(0, 0);
    if (readerOpener === completeLetterButton && !completeLetterButton.closest('[hidden]')) {
      completeLetterButton.focus();
    } else if (sceneObject.hidden || scene.dataset.chapter !== previousChapter) {
      sceneTitle.focus({ preventScroll: true });
    } else {
      sceneObject.focus();
    }
  }
}

const memoryPairItems = [
  { id: 'bike', label: 'Bike 100 km', src: 'images/2026/DAVI/davi-01.jpeg' },
  { id: 'boxe', label: 'Boxe', src: 'images/2026/DAVI/davi-14.jpeg' },
  { id: 'europa', label: 'Europa', src: 'images/2026/DAVI/davi-11.jpeg' },
];

const gabiLanternWishes = [
  { label: 'Seu sorriso', x: 24, y: 34, sway: 8, delay: -.4 },
  { label: 'Sua força', x: 76, y: 32, sway: -9, delay: -1.6 },
  { label: 'Sua fé', x: 50, y: 54, sway: 9, delay: -2.3 },
  { label: 'Sua delicadeza', x: 24, y: 74, sway: -8, delay: -.9 },
  { label: 'Nosso futuro', x: 76, y: 74, sway: 9, delay: -1.9 },
];

function shuffleList(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function setupPairBoard(board, status, celebration) {
  const deck = shuffleList([...memoryPairItems, ...memoryPairItems]);
  const cards = deck.map((item, idx) => {
    const card = document.createElement('button');
    card.className = 'pair-card';
    card.type = 'button';
    card.dataset.symbol = item.id;
    card.dataset.label = item.label;
    card.setAttribute('aria-label', 'Carta ' + (idx + 1) + ', fechada');

    const inner = document.createElement('span');
    inner.className = 'pair-card-inner';
    inner.setAttribute('aria-hidden', 'true');

    const back = document.createElement('span');
    back.className = 'pair-card-back';
    const emblem = document.createElement('span');
    emblem.className = 'pair-card-emblem';
    emblem.textContent = '✦';
    back.append(emblem);

    const front = document.createElement('span');
    front.className = 'pair-card-front';
    const img = document.createElement('img');
    img.src = item.src;
    img.alt = '';
    img.loading = 'eager';
    img.decoding = 'async';
    const label = document.createElement('span');
    label.className = 'pair-card-label';
    label.textContent = item.label;
    front.append(img, label);

    inner.append(back, front);
    card.append(inner);
    board.append(card);
    return card;
  });

  let firstCard = null;
  let checking = false;
  let matches = 0;

  function turn(card, open, matched = false) {
    const number = cards.indexOf(card) + 1;
    card.toggleAttribute('data-revealed', open);
    card.toggleAttribute('data-matched', matched);
    card.setAttribute('aria-label', 'Carta ' + number + ', ' + (open ? card.dataset.label : 'fechada') + (matched ? ', par encontrado' : ''));
    if (matched) {
      card.setAttribute('aria-disabled', 'true');
    }
  }

  board.addEventListener('click', async event => {
    const card = event.target.closest('.pair-card');
    if (!card || card.hasAttribute('data-revealed') || checking) {
      return;
    }
    turn(card, true);
    if (!firstCard) {
      firstCard = card;
      return;
    }

    const previous = firstCard;
    firstCard = null;
    if (previous.dataset.symbol === card.dataset.symbol) {
      turn(previous, true, true);
      turn(card, true, true);
      matches += 1;
      if (matches === memoryPairItems.length) {
        status.textContent = 'Todos os pares! Agora é a vez de Nós dois ✨';
        burstCelebration(celebration, {
          symbols: ['✦', '♥', '★'],
          colors: ['#d49c3d', '#9e3e50', '#c88c3a', '#426046'],
          count: 14,
          originX: 50,
          originY: 50,
        });
        readerNext.textContent = 'Ir para Nós dois';
        readerNext.focus();
      } else {
        const left = memoryPairItems.length - matches;
        status.textContent = left === 1 ? 'Dois pares! Só falta mais um.' : 'Um par! Faltam ' + left + '.';
      }
    } else {
      checking = true;
      status.textContent = 'Quase! Tente outro par.';
      await new Promise(resolve => setTimeout(resolve, 720));
      if (!board.isConnected) {
        return;
      }
      turn(previous, false);
      turn(card, false);
      checking = false;
    }
  });
}

function showInterlude({ game, kind, chapter, title, previousLabel = 'Voltar à Gabi', nextLabel }) {
  reader.dataset.kind = kind ?? (chapter + '-interlude');
  reader.dataset.chapter = chapter;
  delete reader.dataset.page;
  delete reader.dataset.interaction;
  delete reader.dataset.scratchDone;
  delete reader.dataset.candleLit;
  delete reader.dataset.dafoeRevealed;
  delete reader.dataset.houseUnlocked;
  readerTitle.textContent = title;
  readerPosition.hidden = true;
  readerPrevious.disabled = false;
  readerPrevious.textContent = previousLabel;
  readerNext.textContent = nextLabel;
  readerContent.replaceChildren(game);
  hidePascalRoamer();
  window.scrollTo(0, 0);
  readerTitle.focus({ preventScroll: true });
}

const emptyEnvelopeMessages = [
  'Aqui só tinha um beijinho 😘 — tenta outro!',
  'Quase! Ganhou um abraço apertado. Só falta um!',
];

function showGabiInterlude() {
  const game = gabiInterlude.content.cloneNode(true);
  const root = game.firstElementChild;
  const prompt = root.querySelector('.game-prompt');
  const envelopes = [...root.querySelectorAll('.heart-envelope')];
  const celebration = root.querySelector('.game-celebration');
  const status = root.querySelector('.pair-status');

  const heartIndex = Math.floor(Math.random() * envelopes.length);
  envelopes[heartIndex].setAttribute('data-heart', '');

  // Track visual slot [0, 1, 2] of each DOM envelope for animated shell-game swaps
  const slots = [0, 1, 2];
  let shuffling = effectsEnabled();
  let misses = 0;

  function syncSlotTransforms(arcMap = {}) {
    envelopes.forEach((env, domIdx) => {
      env.style.setProperty('--env-delta', String(slots[domIdx] - domIdx));
      env.style.setProperty('--env-arc', (arcMap[domIdx] ?? 0) + 'px');
      env.setAttribute('aria-label', 'Abrir envelope ' + (slots[domIdx] + 1));
    });
  }

  for (const envelope of envelopes) {
    if (shuffling) {
      envelope.setAttribute('aria-disabled', 'true');
    }
    envelope.addEventListener('click', () => {
      if (shuffling || envelope.hasAttribute('aria-disabled')) {
        return;
      }
      const domIdx = envelopes.indexOf(envelope);
      const found = envelope.hasAttribute('data-heart');
      envelope.setAttribute('data-open', '');
      envelope.setAttribute('aria-disabled', 'true');
      envelope.setAttribute('aria-label', 'Envelope ' + (slots[domIdx] + 1) + (found ? ', coração encontrado' : ', bilhetinho carinhoso'));
      if (found) {
        status.textContent = 'Achou o coração, vidoca! ❤️';
        for (const other of envelopes) {
          other.setAttribute('aria-disabled', 'true');
        }
        burstCelebration(celebration, {
          symbols: ['♥', '♡', '✦'],
          colors: ['#a63c4f', '#cf5c6e', '#d99e48', '#8a2b3c'],
          count: 14,
          originX: slots[domIdx] === 0 ? 22 : slots[domIdx] === 1 ? 50 : 78,
          originY: 46,
        });
        readerNext.textContent = 'Continuar álbum';
        readerNext.focus();
      } else {
        status.textContent = emptyEnvelopeMessages[Math.min(misses, emptyEnvelopeMessages.length - 1)];
        misses += 1;
      }
    });
  }

  showInterlude({ game, chapter: 'gabi', title: 'Cadê o coração?', nextLabel: 'Pular jogo' });

  if (!shuffling) {
    prompt.textContent = 'Escondi um coração em um destes envelopes. Qual será?';
    return;
  }

  (async () => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    await wait(240);
    if (!root.isConnected) return;
    envelopes[heartIndex].setAttribute('data-peek', '');
    await wait(760);
    if (!root.isConnected) return;
    envelopes[heartIndex].removeAttribute('data-peek');
    await wait(360);
    if (!root.isConnected) return;

    const swaps = shuffleList([[0, 1], [1, 2], [0, 2]]);
    for (const [slotA, slotB] of swaps) {
      const domA = slots.indexOf(slotA);
      const domB = slots.indexOf(slotB);
      slots[domA] = slotB;
      slots[domB] = slotA;
      syncSlotTransforms({ [domA]: -12, [domB]: 12 });
      await wait(390);
      if (!root.isConnected) return;
      syncSlotTransforms();
      await wait(110);
      if (!root.isConnected) return;
    }

    shuffling = false;
    prompt.textContent = 'Escondi o coração… em qual envelope ele parou?';
    for (const envelope of envelopes) {
      envelope.removeAttribute('aria-disabled');
    }
  })();
}

function showGabiLanternsInterlude() {
  const game = gabiLanterns.content.cloneNode(true);
  const root = game.firstElementChild;
  const stage = root.querySelector('.lantern-stage');
  const celebration = root.querySelector('.game-celebration');
  const status = root.querySelector('.pair-status');
  const prompt = root.querySelector('.game-prompt');
  let litCount = 0;

  gabiLanternWishes.forEach((wish, index) => {
    const btn = document.createElement('button');
    btn.className = 'wish-lantern';
    btn.type = 'button';
    btn.style.setProperty('--wish-x', wish.x + '%');
    btn.style.setProperty('--wish-y', wish.y + '%');
    btn.style.setProperty('--wish-sway', wish.sway + 'px');
    btn.style.setProperty('--wish-delay', wish.delay + 's');
    btn.setAttribute('aria-label', 'Acender lanterna ' + (index + 1));

    const body = document.createElement('span');
    body.className = 'wish-lantern-body';
    body.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.className = 'wish-lantern-label';
    label.textContent = wish.label;

    btn.append(body, label);
    stage.append(btn);

    btn.addEventListener('click', () => {
      if (btn.hasAttribute('data-lit')) {
        return;
      }
      btn.setAttribute('data-lit', '');
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('aria-label', 'Lanterna acesa: ' + wish.label);
      litCount += 1;
      root.dataset.litCount = String(litCount);
      burstCelebration(celebration, {
        symbols: ['✦', '✧', '♥'],
        colors: ['#fff2ba', '#ffd16d', '#f4b54c', '#e5b8f4'],
        count: 10,
        originX: wish.x,
        originY: Math.max(18, wish.y - 14),
      });

      if (litCount === gabiLanternWishes.length) {
        prompt.textContent = 'Todas as lanternas acesas no céu de Corona!';
        status.textContent = 'Vejo enfim a luz brilhar… você é o meu novo sonho, Gabi ✨';
        burstCelebration(celebration, {
          symbols: ['✦', '★', '♥'],
          colors: ['#fff4c4', '#ffd068', '#f0a642', '#e0b3f2'],
          count: 18,
          originX: 50,
          originY: 42,
        });
        readerNext.textContent = 'Ir para o Davi';
        readerNext.focus();
      } else {
        const left = gabiLanternWishes.length - litCount;
        status.textContent = left === 1
          ? 'Quatro lanternas no ar! Só falta a última ✨'
          : litCount + ' de ' + gabiLanternWishes.length + ' lanternas acesas ✨';
      }
    });
  });

  showInterlude({
    game,
    kind: 'gabi-lanterns',
    chapter: 'gabi',
    title: 'Noite das Lanternas',
    previousLabel: 'Voltar à Gabi',
    nextLabel: 'Pular para o Davi',
  });
}

function showDaviInterlude() {
  const game = daviInterlude.content.cloneNode(true);
  const root = game.firstElementChild;
  setupPairBoard(
    root.querySelector('.pair-board'),
    root.querySelector('.pair-status'),
    root.querySelector('.game-celebration'),
  );
  showInterlude({
    game,
    kind: 'davi-interlude',
    chapter: 'davi',
    title: 'Pares de Natal',
    previousLabel: 'Voltar ao Davi',
    nextLabel: 'Pular para Nós dois',
  });
}

const coupleQuizQuestions = [
  {
    prompt: 'Qual pizzaria virou praticamente a nossa segunda casa em 2026?',
    options: [
      { label: 'Don Raffaele 🍕', correct: true, reply: 'Acertou! Maratona Don Raffaele eterna 😂🍕' },
      { label: 'Miojo de madrugada', correct: false, reply: 'Até pode rolar, mas uma certa pizzaria ganhou de lavada!' },
      { label: 'Lanche espacial', correct: false, reply: 'Hahaha tenta de novo, bebê!' },
    ],
  },
  {
    prompt: 'Qual foi o maior passo que a gente deu juntos esse ano?',
    options: [
      { label: 'Comprar nossa casa 🏡', correct: true, reply: 'SIMMM! Nossa casa comprada juntos ❤️🏡' },
      { label: 'Zerar os filmes do cinema', correct: false, reply: 'Quase com a maratona, mas teve uma conquista gigante!' },
      { label: 'Comer 50 pudins', correct: false, reply: 'O pudim tava bom demais, mas teve uma muito maior!' },
    ],
  },
  {
    prompt: 'Qual é a parte favorita do Davi em todos esses rolês?',
    options: [
      { label: 'Estar com você ❤️', correct: true, reply: 'Sempre, em qualquer lugar! Te amo infinitamente ❤️' },
      { label: 'Comer pizza', correct: false, reply: 'A pizza é boa, mas perde fácil pra sua companhia 😘' },
      { label: 'Treinar no espelho', correct: false, reply: 'Kkkkkk boa tentativa, mas tem uma muito mais óbvia!' },
    ],
  },
];

function showNosDoisInterlude() {
  const game = nosDoisInterlude.content.cloneNode(true);
  const root = game.firstElementChild;
  const stepEl = root.querySelector('.couple-quiz-step');
  const promptEl = root.querySelector('.game-prompt');
  const optionsEl = root.querySelector('.couple-quiz-options');
  const celebration = root.querySelector('.game-celebration');
  const status = root.querySelector('.pair-status');
  let qIndex = 0;
  let advancing = false;

  function renderQuestion() {
    const q = coupleQuizQuestions[qIndex];
    stepEl.textContent = 'Pergunta ' + (qIndex + 1) + ' de ' + coupleQuizQuestions.length;
    promptEl.textContent = q.prompt;
    status.textContent = '';
    optionsEl.replaceChildren();

    for (const option of q.options) {
      const btn = document.createElement('button');
      btn.className = 'mustache-poll-option';
      btn.type = 'button';
      btn.textContent = option.label;
      btn.addEventListener('click', async () => {
        if (advancing) return;
        status.textContent = option.reply;
        if (!option.correct) {
          btn.setAttribute('data-dodged', '');
          setTimeout(() => btn.removeAttribute('data-dodged'), 360);
          return;
        }
        advancing = true;
        btn.setAttribute('data-selected', '');
        burstCelebration(celebration, {
          symbols: ['♥', '✦', '★'],
          colors: ['#a63c4f', '#d49c3d', '#f0c97a', '#662d37'],
          count: 12,
          originX: 50,
          originY: 50,
        });
        await new Promise(resolve => setTimeout(resolve, 950));
        if (!root.isConnected) return;
        qIndex += 1;
        advancing = false;
        if (qIndex < coupleQuizQuestions.length) {
          renderQuestion();
        } else {
          stepEl.textContent = '3 de 3 · Gabaritou! ❤️';
          promptEl.textContent = 'Você conhece a nossa história de cor!';
          optionsEl.replaceChildren();
          status.textContent = 'Bora continuar revivendo o nosso ano juntos ✨';
          readerNext.textContent = 'Continuar álbum';
          readerNext.focus();
        }
      });
      optionsEl.append(btn);
    }
  }

  renderQuestion();
  showInterlude({
    game,
    kind: 'nos-dois-interlude',
    chapter: 'nos-dois',
    title: 'Quiz de Nós Dois',
    previousLabel: 'Voltar às fotos',
    nextLabel: 'Pular quiz',
  });
}

function movePhoto(step) {
  const nextPhoto = currentPhoto + step;
  if (nextPhoto >= 0 && nextPhoto < photos.length) {
    if (step > 0 && !gabiInterludeDone && photos[currentPhoto].entry.dataset.interlude === 'gabi') {
      showGabiInterlude();
    } else if (step > 0 && !gabiLanternsDone &&
        photos[currentPhoto].chapter.id === 'gabi-2026' && photos[nextPhoto].chapter.id === 'davi-2026') {
      showGabiLanternsInterlude();
    } else if (step > 0 && !daviInterludeDone &&
        photos[currentPhoto].chapter.id === 'davi-2026' && photos[nextPhoto].chapter.id === 'nos-dois-2026') {
      showDaviInterlude();
    } else if (step > 0 && !nosDoisInterludeDone && photos[currentPhoto].entry.dataset.interlude === 'nos-dois') {
      showNosDoisInterlude();
    } else {
      showPhoto(nextPhoto);
    }
  }
}

function bringGiftForward() {
  const gift = giftWrap.getBoundingClientRect();
  const deltaX = innerWidth / 2 - gift.left - gift.width / 2;
  const deltaY = innerHeight / 2 - gift.top - gift.height / 2;
  const targetWidth = Math.min(352, Math.max(192, innerWidth * .56), innerWidth - 32);
  const scale = targetWidth / gift.width;
  scene.dataset.approaching = '';
  return giftWrap.animate([
    { transform: 'translate3d(0, 0, 0) scale(1)' },
    { transform: 'translate3d(' + deltaX + 'px, ' + deltaY + 'px, 0) scale(' + scale + ')' },
  ], { duration: 520, easing: 'cubic-bezier(.2,.72,.22,1)', fill: 'forwards' });
}

const tearLabels = ['Rasgar o papel', 'Rasgar mais', 'Rasgar a última parte'];

function renderUnwrapping() {
  const revealed = tornParts === wrappingScraps.length;
  wrappingScraps.forEach((scrap, index) => {
    scrap.hidden = index < tornParts;
  });
  unwrapSteps.forEach((step, index) => {
    step.toggleAttribute('data-done', index < tornParts);
  });
  wrappingRibbon.hidden = tornParts > 0;
  unwrapping.dataset.torn = String(tornParts);
  unwrapping.toggleAttribute('data-revealed', revealed);
  unwrapHint.hidden = revealed;
  const label = tearLabels[tornParts] ?? 'Abrindo o álbum…';
  tearButton.textContent = label;
  unwrapBox.setAttribute('aria-label', label);
  unwrapBox.setAttribute('aria-disabled', String(revealed));
}

async function tearNextScrap() {
  if (unwrapping.hidden || tearingPaper || tornParts === wrappingScraps.length) {
    return;
  }

  const pieces = [wrappingScraps[tornParts]];
  if (tornParts === 0) {
    pieces.push(wrappingRibbon);
  }

  paperTear.currentTime = 0;
  paperTear.playbackRate = .94 + tornParts * .07;
  paperTear.play().catch(() => {});

  tornParts += 1;
  tearingPaper = true;
  tearButton.setAttribute('aria-disabled', 'true');
  unwrapBox.setAttribute('aria-disabled', 'true');
  for (const piece of pieces) {
    piece.classList.add('is-tearing');
  }
  const animations = pieces.flatMap(piece => piece.getAnimations());
  await Promise.allSettled(animations.map(animation => animation.finished));

  renderUnwrapping();
  for (const piece of pieces) {
    piece.classList.remove('is-tearing');
  }
  if (tornParts === wrappingScraps.length && !unwrapping.hidden) {
    await new Promise(resolve => setTimeout(resolve, 850));
    if (!unwrapping.hidden) {
      openAlbum();
    }
  }
  tearingPaper = false;
  if (tornParts < wrappingScraps.length) {
    tearButton.removeAttribute('aria-disabled');
    unwrapBox.removeAttribute('aria-disabled');
  }
}

function closeUnwrapping() {
  if (unwrapping.hidden) {
    return;
  }
  setYearbookView('room');
  renderRoom();
  window.scrollTo(0, 0);
  if (!yearbook.closest('[hidden]')) {
    sceneObject.focus();
  }
}

tearButton.addEventListener('click', tearNextScrap);
unwrapBackButton.addEventListener('click', closeUnwrapping);

let unwrapDrag = null;
let unwrapDragged = false;

unwrapBox.addEventListener('click', () => {
  if (unwrapDragged) {
    unwrapDragged = false;
    return;
  }
  tearNextScrap();
});

unwrapBox.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    tearNextScrap();
  }
});

unwrapBox.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || tearingPaper || tornParts === wrappingScraps.length) {
    return;
  }
  unwrapDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  unwrapDragged = false;
  unwrapBox.setPointerCapture(event.pointerId);
});

unwrapBox.addEventListener('pointermove', event => {
  if (unwrapDrag?.id !== event.pointerId) {
    return;
  }
  const dx = event.clientX - unwrapDrag.x;
  const dy = event.clientY - unwrapDrag.y;
  if (Math.hypot(dx, dy) >= 26) {
    unwrapDrag = null;
    unwrapDragged = true;
    tearNextScrap();
  }
});

unwrapBox.addEventListener('pointerup', event => {
  if (unwrapDrag?.id === event.pointerId) {
    unwrapDrag = null;
  }
});

unwrapBox.addEventListener('lostpointercapture', () => {
  unwrapDrag = null;
});

async function openSceneObject() {
  if (sceneObject.disabled || sceneObject.hidden || !reader.hidden || !unwrapping.hidden) {
    return;
  }

  const opensLetter = seenPhotos === photos.length;
  const opensGift = !opensLetter && tornParts < wrappingScraps.length;
  if (!opensGift && !opensLetter) {
    openAlbum();
    return;
  }

  sceneObject.disabled = true;
  const approach = opensGift && effectsEnabled() ? bringGiftForward() : null;
  try {
    if (approach) {
      await Promise.allSettled([approach.finished]);
    }
    if (yearbook.closest('[hidden]')) {
      return;
    }
    if (opensGift) {
      renderUnwrapping();
      setYearbookView('unwrapping');
      window.scrollTo(0, 0);
      tearButton.focus();
      return;
    }

    startLetterTrack();
    scene.dataset.opening = '';
    const animations = sceneObject.getAnimations({ subtree: true })
      .filter(animation => Number.isFinite(animation.effect?.getTiming().iterations));
    await Promise.allSettled(animations.map(animation => animation.finished));
    if (yearbook.closest('[hidden]')) {
      return;
    }
    letterOpened = true;
    archiveLetter.hidden = false;
    renderRoom();
    openDedication(sceneObject);
  } finally {
    approach?.cancel();
    delete scene.dataset.approaching;
    delete scene.dataset.opening;
    sceneObject.disabled = false;
  }
}

function toggleArchive(show) {
  setYearbookView(show ? 'archive' : 'room');
  window.scrollTo(0, 0);
  if (show) {
    document.getElementById('archive-title').focus({ preventScroll: true });
  } else if (!completeArchiveButton.closest('[hidden]')) {
    completeArchiveButton.focus();
  } else {
    archiveToggle.focus();
  }
}

effectsToggle.addEventListener('click', () => {
  const paused = yearbook.classList.toggle('effects-paused');
  effectsToggle.textContent = paused ? 'Retomar efeitos' : 'Pausar efeitos';
});
archiveToggle.addEventListener('click', () => toggleArchive(archive.hidden));
archive.querySelector('.archive-back').addEventListener('click', () => toggleArchive(false));
archiveLetter.addEventListener('click', () => openDedication(archiveLetter));
completeLetterButton.addEventListener('click', () => openDedication(completeLetterButton));
completeArchiveButton.addEventListener('click', () => toggleArchive(true));

readerClose.addEventListener('click', closeReader);
readerReturn.addEventListener('click', closeReader);
readerPrevious.addEventListener('click', () => {
  if (['davi-interlude', 'gabi-interlude', 'gabi-lanterns', 'nos-dois-interlude'].includes(reader.dataset.kind)) {
    showPhoto(currentPhoto);
  } else {
    movePhoto(-1);
  }
});
readerNext.addEventListener('click', () => {
  if (reader.dataset.kind === 'gabi-intro') {
    showPhoto(0);
    readerTitle.focus({ preventScroll: true });
  } else if (['davi-interlude', 'gabi-interlude', 'gabi-lanterns', 'nos-dois-interlude'].includes(reader.dataset.kind)) {
    if (reader.dataset.kind === 'gabi-interlude') {
      gabiInterludeDone = true;
    } else if (reader.dataset.kind === 'gabi-lanterns') {
      gabiLanternsDone = true;
    } else if (reader.dataset.kind === 'nos-dois-interlude') {
      nosDoisInterludeDone = true;
    } else {
      daviInterludeDone = true;
    }
    movePhoto(1);
    readerTitle.focus({ preventScroll: true });
  } else if (currentPhoto === photos.length - 1) {
    closeReader();
  } else {
    movePhoto(1);
  }
});

document.addEventListener('keydown', event => {
  if (yearbook.closest('[hidden]') || event.target.closest('input, textarea, select')) {
    return;
  }
  if (!reader.hidden && !readerPosition.hidden && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault();
    movePhoto(event.key === 'ArrowLeft' ? -1 : 1);
  } else if (event.key === 'Escape') {
    if (!reader.hidden) {
      closeReader();
    } else if (!unwrapping.hidden) {
      closeUnwrapping();
    } else if (!archive.hidden) {
      toggleArchive(false);
    }
  }
});

readerContent.addEventListener('touchstart', event => {
  photoSwipe = readerPosition.hidden || event.touches.length !== 1 || event.target.closest('.scratch-frame')
    ? null
    : { x: event.touches[0].clientX, y: event.touches[0].clientY };
}, { passive: true });
readerContent.addEventListener('touchend', event => {
  if (!photoSwipe) {
    return;
  }
  const dx = event.changedTouches[0].clientX - photoSwipe.x;
  const dy = event.changedTouches[0].clientY - photoSwipe.y;
  photoSwipe = null;
  if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    movePhoto(dx < 0 ? 1 : -1);
  }
}, { passive: true });
readerContent.addEventListener('touchcancel', () => {
  photoSwipe = null;
});

sceneObject.addEventListener('click', openSceneObject);
sceneObject.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || giftWrap.hidden || sceneObject.disabled) {
    return;
  }
  ribbonDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  sceneObject.setPointerCapture(event.pointerId);
});
sceneObject.addEventListener('pointermove', event => {
  if (ribbonDrag?.id !== event.pointerId) {
    return;
  }
  const distance = event.clientX - ribbonDrag.x;
  giftWrap.style.setProperty('--ribbon-pull', Math.max(-26, Math.min(26, distance / 2)) + 'px');
});
sceneObject.addEventListener('pointerup', event => {
  if (ribbonDrag?.id !== event.pointerId) {
    return;
  }
  const distance = Math.hypot(event.clientX - ribbonDrag.x, event.clientY - ribbonDrag.y);
  ribbonDrag = null;
  giftWrap.style.removeProperty('--ribbon-pull');
  if (distance >= 28) {
    openSceneObject();
  }
});
sceneObject.addEventListener('lostpointercapture', () => {
  ribbonDrag = null;
  giftWrap.style.removeProperty('--ribbon-pull');
});

renderRoom();

window.addEventListener('hashchange', selectEditionFromUrl);
selectEditionFromUrl();

const quizDialog = document.getElementById('quiz-dialog');
const quizMemory = document.getElementById('quiz-memory');
const quizMessage = document.getElementById('quiz-message');
const quizButtons = [...quizDialog.querySelectorAll('.quiz-buttons button')];
let quizPhase = 0;

function showQuiz() {
  quizPhase = 0;
  quizMessage.textContent = '';
  quizButtons.forEach((button, index) => {
    button.textContent = ['50', '55', '53'][index];
  });
  quizDialog.showModal();
}

function revealMemory(memory) {
  const revealButton = memory.querySelector('.reveal-button');
  const heading = memory.querySelector('h3');
  const content = memory.querySelector('.memory-content');

  revealButton.hidden = true;
  if (content) {
    content.hidden = false;
  }
  memory.classList.add('is-open');
  heading.focus({ preventScroll: true });

  if (memory.querySelector('#reading-result')) {
    window.setTimeout(() => {
      document.getElementById('reading-status').hidden = true;
      document.getElementById('reading-result').hidden = false;
    }, 5000);
  }
}

quizButtons.forEach((button, index) => {
  button.addEventListener('click', () => {
    if (quizPhase === 0 && index === 0) {
      quizButtons[0].textContent = '55';
      quizButtons[1].textContent = '50';
      quizMessage.textContent = 'ERROU??? TA DORMINDO BEBE?';
      quizPhase = 1;
    } else if (quizPhase === 1 && index === 1) {
      quizButtons.forEach((option, optionIndex) => {
        option.textContent = ['23', '01', '05'][optionIndex];
      });
      quizMessage.textContent = 'Eu tava brincando kkkk te amo.';
      quizPhase = 2;
    } else if (quizPhase === 2 || index === 1) {
      quizDialog.close();
      revealMemory(quizMemory);
    } else {
      quizMessage.textContent = 'Resposta incorreta. Tente novamente.';
    }
  });
});

const memoryEntries = [...memories.querySelectorAll('.memory')];
const secondTrackStart = memoryEntries.indexOf(document.getElementById('second-track-start'));

memoryEntries.forEach((memory, index) => {
  const heading = memory.querySelector('h3');
  const content = memory.querySelector('.memory-content');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reveal-button';
  button.textContent = 'Abrir';
  button.setAttribute('aria-label', 'Abrir: ' + heading.textContent);

  heading.tabIndex = -1;
  if (content) {
    content.id = 'memory-content-' + (index + 1);
    content.hidden = true;
    button.setAttribute('aria-controls', content.id);
  } else if (memory === quizMemory) {
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', quizDialog.id);
  }
  memory.append(button);

  button.addEventListener('click', () => {
    if (index >= secondTrackStart && activeTrack !== secondTrack) {
      activeTrack.pause();
      activeTrack = secondTrack;
    }
    if (musicPreference === 'auto') {
      musicPreference = 'on';
    }
    syncPlayback();

    if (memory === quizMemory) {
      showQuiz();
    } else {
      revealMemory(memory);
    }
  });
});
