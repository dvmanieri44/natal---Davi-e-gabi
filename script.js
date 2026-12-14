const tabs = [...document.querySelectorAll('[role="tab"]')];
const musicToggle = document.getElementById('music-toggle');
const firstTrack = document.getElementById('bg-music');
const secondTrack = document.getElementById('bg-music-alt');
const yearbookTrack = document.getElementById('bg-music-2026');
const gabiTrack = document.getElementById('bg-music-gabi');
const daviTrack = document.getElementById('bg-music-davi');
const chapterTracks = new Map([['gabi-2026', gabiTrack], ['davi-2026', daviTrack]]);
const yearbookMusicToggles = document.querySelectorAll('.yearbook-music-toggle');
const yearbookFadeMs = 1600;
const yearbookTracks = new Map([yearbookTrack, ...chapterTracks.values()].map(track => {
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

function fadeYearbookTrack(track, level, duration) {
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
      mix.gain.linearRampToValueAtTime(level, now + duration / 1000);
    } else {
      mix.gain.setValueAtTime(level, now);
    }
  } else if (duration) {
    const initial = track.volume;
    const started = performance.now();
    const fade = now => {
      const progress = Math.max(0, Math.min((now - started) / duration, 1));
      track.volume = initial + (level - initial) * progress;
      if (progress < 1) {
        mix.fadeFrame = requestAnimationFrame(fade);
      }
    };
    mix.fadeFrame = requestAnimationFrame(fade);
  } else {
    track.volume = level;
  }

  if (level === 0) {
    if (duration) {
      mix.pauseTimer = setTimeout(() => track.pause(), duration);
    } else {
      track.pause();
    }
  }
}

function syncYearbookPlayback(requested, stopImmediately) {
  if (!stopImmediately && requested === yearbookTarget && (!requested || !requested.paused)) {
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
  requested.play().then(() => {
    if (yearbookTarget === requested) {
      for (const track of yearbookTracks.keys()) {
        fadeYearbookTrack(track, track === requested ? .5 : 0, yearbookFadeMs);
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
const roomMotion = matchMedia('(prefers-reduced-motion: no-preference)');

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

function preloadImage(src) {
  if (!src) {
    return Promise.resolve();
  }
  if (preloadedImages.has(src)) {
    return preloadedImages.get(src).ready;
  }
  const image = new Image();
  image.loading = 'eager';
  image.decoding = 'sync';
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

const sceneImageSources = [
  'images/natal-pinheiro.webp',
  'images/sala-natal-2026.webp',
  'images/embrulho-2026.webp',
];
const yearbookImageSources = [
  ...sceneImageSources,
  ...[...document.querySelectorAll('#edicao-2026 img')].map(img => img.getAttribute('src')),
];
const archive2025ImageSources = [...document.querySelectorAll('#edicao-2025 img')]
  .map(img => img.getAttribute('src'));

const yearbookImagesReady = preloadImageList(yearbookImageSources);
preloadImageList(archive2025ImageSources);

async function enterYearbook(reveal) {
  const waitImages = Promise.race([
    yearbookImagesReady,
    new Promise(resolve => setTimeout(resolve, 4000)),
  ]);

  if (!roomMotion.matches) {
    await waitImages;
    reveal();
    syncPlayback();
    return;
  }

  const main = yearbook.closest('main');
  const playStage = stage => {
    yearbookEntry.dataset.stage = stage;
    return Promise.allSettled(yearbookEntry.getAnimations({ subtree: true }).map(animation => animation.finished));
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
const paperTear = document.getElementById('paper-tear-sound');
const reader = document.getElementById('gift-reader');
const readerTitle = document.getElementById('gift-reader-title');
const readerContent = reader.querySelector('.gift-reader-content');
const readerScrollHint = reader.querySelector('.reader-scroll-hint');
const readerPosition = reader.querySelector('.gift-reader-position');
const readerNavigation = reader.querySelector('.gift-reader-navigation');
const readerPrevious = reader.querySelector('.gift-reader-previous');
const readerNext = reader.querySelector('.gift-reader-next');
const readerReturn = reader.querySelector('.gift-reader-footer button');
const gabiIntro = document.getElementById('gabi-intro-2026');
const gabiInterlude = document.getElementById('gabi-interlude-2026');
const daviInterlude = document.getElementById('davi-interlude-2026');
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

// 26 unique coordinates on the 1536 × 1024 room photo (1 per unlocked memory, rising up the tree).
const progressTreePositions = [
  [885, 685], [1015, 710], [1165, 730], [1310, 695], [1395, 650],
  [945, 625], [1085, 645], [1255, 620], [1355, 575], [860, 565],
  [995, 545], [1135, 560], [1275, 520], [1375, 480], [925, 470],
  [1065, 465], [1215, 440], [1325, 395], [990, 385], [1120, 370],
  [1255, 325], [1045, 295], [1185, 265], [1095, 215], [1165, 145],
  [1142, 62],
];

const photos = [...archive.querySelectorAll('.chapter-photo')].map((entry, photoIndex) => {
  const light = document.createElement('li');
  const bulb = document.createElement('span');
  const treeLight = document.createElement('span');
  const [treeX, treeY] = progressTreePositions[photoIndex % progressTreePositions.length];

  bulb.className = 'gift-bulb';
  light.append(bulb);
  for (let index = 0; index < 2; index++) {
    const led = document.createElement('span');
    led.className = 'gift-bulb gift-led';
    light.append(led);
  }
  treeLight.style.left = (100 * treeX / 1536) + '%';
  treeLight.style.top = (100 * treeY / 1024) + '%';
  treeLight.style.setProperty('--tree-light-delay', -((photoIndex * .23) % 1.8) + 's');
  giftLights.append(light);
  treeLights.append(treeLight);

  return {
    entry,
    chapter: entry.closest('.yearbook-chapter'),
    figure: entry.querySelector('figure'),
    light,
    treeLight,
  };
});

let seenPhotos = 0;
let currentPhoto = 0;
let gabiInterludeDone = false;
let daviInterludeDone = false;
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

  photos.forEach(({ light, treeLight }, index) => {
    light.dataset.giftState = index < seenPhotos ? 'opened' : index === seenPhotos ? 'ready' : 'locked';
    treeLight.hidden = index >= seenPhotos;
  });

  if (changedChapter && roomMotion.matches) {
    sceneTitle.animate(
      [{ opacity: .3, translate: '0 .5rem' }, { opacity: 1, translate: '0 0' }],
      { duration: 420, easing: 'ease-out' },
    );
  }
}

let readerScrollFrame = 0;

function syncReaderScrollHint() {
  if (!reader.open) {
    readerScrollHint.hidden = true;
    delete reader.dataset.canScroll;
    return;
  }
  const remaining = readerContent.scrollHeight - readerContent.scrollTop - readerContent.clientHeight;
  const hasMore = remaining > 10;
  readerScrollHint.hidden = !hasMore;
  reader.toggleAttribute('data-can-scroll', hasMore);
}

function scheduleReaderScrollCheck() {
  cancelAnimationFrame(readerScrollFrame);
  readerScrollFrame = requestAnimationFrame(() => {
    syncReaderScrollHint();
    for (const image of readerContent.querySelectorAll('img')) {
      if (!image.complete) {
        image.addEventListener('load', syncReaderScrollHint, { once: true });
      }
    }
  });
}

function mountPrint(photo) {
  const mount = document.createElement('span');
  mount.className = 'album-print';
  photo.loading = 'eager';
  photo.decoding = 'sync';
  mount.append(photo);
  return mount;
}

function showPhoto(index) {
  currentPhoto = index;
  seenPhotos = Math.max(seenPhotos, index + 1);
  const { entry, chapter, figure } = photos[index];
  const print = document.createElement('figure');
  const prints = [...figure.querySelectorAll('img')].map(image => mountPrint(image.cloneNode(true)));
  if (prints.length > 1) {
    const group = document.createElement('div');
    group.className = 'photo-group';
    group.append(...prints);
    print.append(group);
  } else {
    print.append(...prints);
  }
  const caption = figure.querySelector('figcaption');
  if (caption) {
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
  readerTitle.textContent = chapter.querySelector('h3').textContent;
  readerPosition.textContent = 'Página ' + (index + 1) + ' de ' + photos.length;
  readerPosition.hidden = false;
  readerNavigation.hidden = false;
  readerReturn.form.hidden = true;
  readerPrevious.hidden = false;
  readerPrevious.disabled = index === 0;
  readerPrevious.textContent = 'Anterior';
  readerNext.textContent = isLast ? 'Ver envelope' : 'Próxima foto';
  readerContent.replaceChildren(print);
  readerContent.scrollTop = 0;
  scheduleReaderScrollCheck();
  renderRoom();
  setYearbookChapterTrack(chapterTracks.get(chapter.id) ?? yearbookTrack);

  if (readerPrevious.disabled && previousFocused) {
    readerNext.focus();
  }
}

function openAlbum() {
  readerOpener = sceneObject;
  if (seenPhotos === 0 && photos[0].chapter.id === 'gabi-2026') {
    reader.dataset.kind = 'gabi-intro';
    reader.dataset.chapter = 'gabi';
    readerTitle.textContent = 'Gabi';
    readerPosition.hidden = true;
    readerNavigation.hidden = false;
    readerPrevious.hidden = true;
    readerReturn.form.hidden = true;
    readerNext.textContent = 'Ver primeira foto';
    readerContent.replaceChildren(gabiIntro.content.cloneNode(true));
    readerContent.scrollTop = 0;
    setYearbookChapterTrack(gabiTrack);
  } else {
    showPhoto(currentPhoto);
  }
  reader.showModal();
  scheduleReaderScrollCheck();
  readerTitle.focus();
}

function openDedication(opener) {
  const letter = dedication.content.cloneNode(true);
  const lastPhoto = photos.at(-1)?.figure.querySelector('img');
  if (lastPhoto) {
    const print = mountPrint(lastPhoto.cloneNode(true));
    print.classList.add('letter-photo');
    letter.querySelector('.dedication-closing').append(print);
  }
  readerOpener = opener;
  reader.dataset.kind = 'letter';
  delete reader.dataset.chapter;
  delete reader.dataset.page;
  delete reader.dataset.layout;
  readerTitle.textContent = 'Para você, Gabi';
  readerPosition.hidden = true;
  readerNavigation.hidden = true;
  readerReturn.form.hidden = false;
  readerReturn.textContent = opener === archiveLetter ? 'Voltar às fotos' : 'Voltar à sala';
  readerContent.replaceChildren(letter);
  readerContent.scrollTop = 0;
  reader.showModal();
  scheduleReaderScrollCheck();
  readerTitle.focus();
}

function setupPairBoard(board, status) {
  const cards = [...board.querySelectorAll('.pair-card')];
  let firstCard = null;
  let checking = false;
  let matches = 0;

  function turn(card, open, matched = false) {
    const number = cards.indexOf(card) + 1;
    const symbol = card.dataset.symbol === 'heart' ? 'coração' : 'estrela';
    card.toggleAttribute('data-revealed', open);
    card.toggleAttribute('data-matched', matched);
    card.setAttribute('aria-label', 'Carta ' + number + ', ' + (open ? symbol : 'fechada') + (matched ? ', par encontrado' : ''));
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
      status.textContent = matches === 2 ? 'Dois pares! Agora é a vez do Davi.' : 'Um par! Falta mais um.';
      if (matches === 2) {
        readerNext.textContent = 'Ir para o Davi';
        readerNext.focus();
      }
    } else {
      checking = true;
      status.textContent = 'Ainda não. Tente outro par.';
      await new Promise(resolve => setTimeout(resolve, 650));
      turn(previous, false);
      turn(card, false);
      checking = false;
    }
  });
}

function showInterlude({ game, chapter, title, nextLabel }) {
  reader.dataset.kind = chapter + '-interlude';
  reader.dataset.chapter = chapter;
  delete reader.dataset.page;
  readerTitle.textContent = title;
  readerPosition.hidden = true;
  readerPrevious.disabled = false;
  readerPrevious.textContent = 'Voltar à Gabi';
  readerNext.textContent = nextLabel;
  readerContent.replaceChildren(game);
  readerContent.scrollTop = 0;
  scheduleReaderScrollCheck();
  readerTitle.focus();
}

function showGabiInterlude() {
  const game = gabiInterlude.content.cloneNode(true);
  const envelopes = [...game.querySelectorAll('.heart-envelope')];
  const status = game.querySelector('.pair-status');
  for (const [index, envelope] of envelopes.entries()) {
    envelope.addEventListener('click', () => {
      if (envelope.hasAttribute('aria-disabled')) {
        return;
      }
      const found = envelope.hasAttribute('data-heart');
      envelope.setAttribute('data-open', '');
      envelope.setAttribute('aria-disabled', 'true');
      envelope.setAttribute('aria-label', 'Envelope ' + (index + 1) + (found ? ', coração encontrado' : ', vazio'));
      status.textContent = found ? 'Achou o coração, vidoca!' : 'Esse envelope está vazio. Tenta outro!';
      if (found) {
        for (const other of envelopes) {
          other.setAttribute('aria-disabled', 'true');
        }
        readerNext.textContent = 'Continuar álbum';
        readerNext.focus();
      }
    });
  }
  showInterlude({ game, chapter: 'gabi', title: 'Cadê o coração?', nextLabel: 'Pular jogo' });
}

function showDaviInterlude() {
  const game = daviInterlude.content.cloneNode(true);
  setupPairBoard(game.querySelector('.pair-board'), game.querySelector('.pair-status'));
  showInterlude({ game, chapter: 'davi', title: 'Pares de Natal', nextLabel: 'Pular para o Davi' });
}

function movePhoto(step) {
  const nextPhoto = currentPhoto + step;
  if (nextPhoto >= 0 && nextPhoto < photos.length) {
    if (step > 0 && !gabiInterludeDone && photos[currentPhoto].entry.dataset.interlude === 'gabi') {
      showGabiInterlude();
    } else if (step > 0 && !daviInterludeDone &&
        photos[currentPhoto].chapter.id === 'gabi-2026' && photos[nextPhoto].chapter.id === 'davi-2026') {
      showDaviInterlude();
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
    { translate: '0 0', scale: 1 },
    { translate: deltaX + 'px ' + deltaY + 'px', scale },
  ], { duration: 560, easing: 'cubic-bezier(.2,.72,.22,1)', fill: 'forwards' });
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
  if (!unwrapping.open || tearingPaper || tornParts === wrappingScraps.length) {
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
  if (tornParts === wrappingScraps.length && unwrapping.open) {
    await new Promise(resolve => setTimeout(resolve, 850));
    if (unwrapping.open) {
      unwrapping.close();
      openAlbum();
    }
  }
  tearingPaper = false;
  if (tornParts < wrappingScraps.length) {
    tearButton.removeAttribute('aria-disabled');
    unwrapBox.removeAttribute('aria-disabled');
  }
}

tearButton.addEventListener('click', tearNextScrap);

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

unwrapping.addEventListener('close', () => {
  if (!reader.open && !yearbook.closest('[hidden]')) {
    renderRoom();
    sceneObject.focus();
  }
});

async function openSceneObject() {
  if (sceneObject.disabled || sceneObject.hidden || reader.open || unwrapping.open) {
    return;
  }

  const opensLetter = seenPhotos === photos.length;
  const opensGift = !opensLetter && tornParts < wrappingScraps.length;
  if (!opensGift && !opensLetter) {
    openAlbum();
    return;
  }

  sceneObject.disabled = true;
  const approach = opensGift && roomMotion.matches ? bringGiftForward() : null;
  try {
    if (approach) {
      await Promise.allSettled([approach.finished]);
    }
    if (yearbook.closest('[hidden]')) {
      return;
    }
    if (opensGift) {
      renderUnwrapping();
      unwrapping.showModal();
      tearButton.focus();
      return;
    }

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
  archive.hidden = !show;
  archiveToggle.setAttribute('aria-expanded', String(show));
  archiveToggle.textContent = show ? 'Ocultar fotos' : 'Rever fotos';
  if (show) {
    document.getElementById('archive-title').focus();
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

readerPrevious.addEventListener('click', () => {
  if (reader.dataset.kind === 'davi-interlude' || reader.dataset.kind === 'gabi-interlude') {
    showPhoto(currentPhoto);
  } else {
    movePhoto(-1);
  }
});
readerNext.addEventListener('click', () => {
  if (reader.dataset.kind === 'gabi-intro') {
    showPhoto(0);
    readerTitle.focus();
  } else if (reader.dataset.kind === 'davi-interlude' || reader.dataset.kind === 'gabi-interlude') {
    if (reader.dataset.kind === 'gabi-interlude') {
      gabiInterludeDone = true;
    } else {
      daviInterludeDone = true;
    }
    movePhoto(1);
    readerTitle.focus();
  } else if (currentPhoto === photos.length - 1) {
    reader.close();
  } else {
    movePhoto(1);
  }
});

reader.addEventListener('keydown', event => {
  if (!readerPosition.hidden && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault();
    movePhoto(event.key === 'ArrowLeft' ? -1 : 1);
  }
});

readerContent.addEventListener('touchstart', event => {
  photoSwipe = readerPosition.hidden || event.touches.length !== 1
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

readerContent.addEventListener('scroll', syncReaderScrollHint, { passive: true });
readerScrollHint.addEventListener('click', () => {
  readerContent.scrollBy({
    top: Math.max(180, readerContent.clientHeight * .6),
    behavior: roomMotion.matches ? 'smooth' : 'auto',
  });
});
window.addEventListener('resize', () => {
  if (reader.open) {
    scheduleReaderScrollCheck();
  }
});

reader.addEventListener('close', () => {
  const previousChapter = scene.dataset.chapter;
  setYearbookChapterTrack(yearbookTrack);
  readerContent.replaceChildren();
  syncReaderScrollHint();
  renderRoom();
  if (readerOpener === archiveLetter) {
    archiveLetter.focus();
  } else if (readerOpener === completeLetterButton && !completeLetterButton.closest('[hidden]')) {
    completeLetterButton.focus();
  } else if (sceneObject.hidden || scene.dataset.chapter !== previousChapter) {
    sceneTitle.focus();
  } else {
    sceneObject.focus();
  }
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
