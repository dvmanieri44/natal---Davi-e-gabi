const tabs = [...document.querySelectorAll('[role="tab"]')];
const musicToggle = document.getElementById('music-toggle');
const firstTrack = document.getElementById('bg-music');
const secondTrack = document.getElementById('bg-music-alt');
const yearbookTrack = document.getElementById('bg-music-2026');
const yearbookMusicToggles = document.querySelectorAll('.yearbook-music-toggle');
yearbookTrack.volume = .5;

let selectedEdition;
let activeTrack = firstTrack;
let musicPreference = 'auto';
let yearbookMusicEnabled = true;

function syncMusicButton() {
  musicToggle.setAttribute('aria-pressed', String(!activeTrack.paused));
  const label = yearbookTrack.paused ? 'Tocar música' : 'Pausar música';
  for (const toggle of yearbookMusicToggles) {
    toggle.textContent = label;
  }
}

function syncPlayback() {
  let requestedTrack = null;
  if (selectedEdition === tabs[0] && musicPreference === 'on') {
    requestedTrack = activeTrack;
  } else if (selectedEdition === tabs[1] && !yearbook.hidden && yearbookMusicEnabled) {
    requestedTrack = yearbookTrack;
  }
  for (const track of [activeTrack, yearbookTrack]) {
    if (track !== requestedTrack) {
      track.pause();
    }
  }
  requestedTrack?.play().catch(syncMusicButton);
  syncMusicButton();
}

for (const track of [firstTrack, secondTrack, yearbookTrack]) {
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
    yearbookMusicEnabled = yearbookTrack.paused;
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

function setupEditionAccess(lock, content, password, onOpen) {
  const form = lock.querySelector('form');
  const passwordInput = form.querySelector('input[type="password"]');
  const passwordError = form.querySelector('.form-error');

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (passwordInput.value.trim() !== password) {
      passwordError.textContent = 'Senha incorreta. Tente novamente.';
      passwordInput.setAttribute('aria-invalid', 'true');
      passwordInput.value = '';
      passwordInput.focus();
      return;
    }

    passwordInput.value = '';
    lock.hidden = true;
    content.hidden = false;
    content.querySelector('h2').focus();
    onOpen?.();
  });

  passwordInput.addEventListener('input', () => {
    passwordInput.removeAttribute('aria-invalid');
    passwordError.textContent = '';
  });
}

setupEditionAccess(document.getElementById('edition-lock'), memories, '2025');
setupEditionAccess(document.getElementById('edition-lock-2026'), yearbook, '2026', syncPlayback);

const scene = yearbook.querySelector('.gift-scene');
const sceneTitle = document.getElementById('scene-title');
const sceneInstruction = scene.querySelector('.scene-instruction');
const sceneObject = scene.querySelector('.scene-object');
const objectLabel = sceneObject.querySelector('.scene-object-label');
const giftWrap = sceneObject.querySelector('.gift-wrap');
const giftSnow = giftWrap.querySelector('.gift-snow');
const envelope = sceneObject.querySelector('.gift-envelope');
const giftLights = scene.querySelector('.gift-lights');
const treeLights = scene.querySelector('.scene-tree-lights');
const ambientLights = scene.querySelector('.tree-ambient-lights');
const giftProgress = scene.querySelector('.gift-progress');
const effectsToggle = scene.querySelector('.gift-effects-toggle');
const archiveToggle = scene.querySelector('.gift-archive-toggle');
const archive = document.getElementById('yearbook-archive');
const archiveLetter = archive.querySelector('.archive-letter');
const unwrapping = document.getElementById('gift-unwrapping');
const wrappingScraps = [...unwrapping.querySelectorAll('.unwrap-scrap')];
const wrappingRibbon = unwrapping.querySelector('.unwrap-ribbon');
const tearButton = unwrapping.querySelector('.unwrap-tear');
const tearProgress = unwrapping.querySelector('.unwrap-progress');
const reader = document.getElementById('gift-reader');
const readerTitle = document.getElementById('gift-reader-title');
const readerContent = reader.querySelector('.gift-reader-content');
const readerPosition = reader.querySelector('.gift-reader-position');
const readerNavigation = reader.querySelector('.gift-reader-navigation');
const readerPrevious = reader.querySelector('.gift-reader-previous');
const readerNext = reader.querySelector('.gift-reader-next');
const readerReturn = reader.querySelector('.gift-reader-footer button');
const dedication = document.getElementById('dedication-2026');
const roomMotion = matchMedia('(prefers-reduced-motion: no-preference)');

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

const photos = [...archive.querySelectorAll('.chapter-photo')].map(entry => {
  const light = document.createElement('li');
  const bulb = document.createElement('span');
  const treeLight = document.createElement('span');

  bulb.className = 'gift-bulb';
  light.append(bulb);
  for (let index = 0; index < 2; index++) {
    const led = document.createElement('span');
    led.className = 'gift-bulb gift-led';
    light.append(led);
  }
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
let tornParts = 0;
let tearingPaper = false;
let letterOpened = false;
let ribbonDrag = null;
let readerOpener = null;
let photoSwipe = null;

function renderRoom() {
  const albumFinished = seenPhotos === photos.length;
  const chapter = albumFinished ? null : photos[currentPhoto].chapter;
  const nextChapter = chapter ? chapter.id.replace('-2026', '') : letterOpened ? 'complete' : 'envelope';
  const changedChapter = scene.dataset.chapter !== nextChapter;
  scene.dataset.chapter = nextChapter;
  sceneTitle.textContent = chapter?.dataset.title ?? (letterOpened ? 'Feliz Natal, meu amor!' : 'Para você, Gabi');
  sceneInstruction.hidden = seenPhotos !== 0;
  sceneObject.hidden = letterOpened;
  sceneObject.disabled = false;
  giftWrap.hidden = seenPhotos !== 0 || tornParts === wrappingScraps.length;
  envelope.hidden = !albumFinished;
  if (albumFinished) {
    objectLabel.textContent = 'Abrir dedicatória';
  } else if (seenPhotos || tornParts === wrappingScraps.length) {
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

function mountPrint(photo) {
  const mount = document.createElement('span');
  mount.className = 'album-print';
  photo.loading = 'eager';
  mount.append(photo);
  return mount;
}

function showPhoto(index) {
  currentPhoto = index;
  seenPhotos = Math.max(seenPhotos, index + 1);
  const { entry, chapter, figure } = photos[index];
  const print = document.createElement('figure');
  print.append(mountPrint(figure.querySelector('img').cloneNode(true)));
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
  readerPosition.textContent = 'Foto ' + (index + 1) + ' de ' + photos.length;
  readerPosition.hidden = false;
  readerNavigation.hidden = false;
  readerReturn.form.hidden = true;
  readerPrevious.disabled = index === 0;
  readerNext.textContent = isLast ? 'Ver envelope' : 'Próxima foto';
  readerContent.replaceChildren(print);
  readerContent.scrollTop = 0;
  renderRoom();

  if (readerPrevious.disabled && previousFocused) {
    readerNext.focus();
  }
}

function openAlbum() {
  readerOpener = sceneObject;
  showPhoto(currentPhoto);
  reader.showModal();
  readerTitle.focus();
}

function openDedication(opener) {
  const letter = dedication.content.cloneNode(true);
  const lastPhoto = photos.at(-1)?.figure.querySelector('img');
  if (lastPhoto) {
    const print = mountPrint(lastPhoto.cloneNode(true));
    print.classList.add('letter-photo');
    letter.querySelector('.dedication-paper').prepend(print);
  }
  letter.firstElementChild.prepend(giftLights.cloneNode(true));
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
  readerTitle.focus();
}

function movePhoto(step) {
  const nextPhoto = currentPhoto + step;
  if (nextPhoto >= 0 && nextPhoto < photos.length) {
    showPhoto(nextPhoto);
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
  wrappingScraps.forEach((scrap, index) => {
    scrap.hidden = index < tornParts;
  });
  wrappingRibbon.hidden = tornParts > 0;
  tearProgress.textContent = tornParts + ' de ' + wrappingScraps.length + ' partes rasgadas';
  tearButton.textContent = tearLabels[tornParts] ?? 'Abrir álbum';
}

tearButton.addEventListener('click', async () => {
  if (!unwrapping.open || tearingPaper || tornParts === wrappingScraps.length) {
    return;
  }

  const pieces = [wrappingScraps[tornParts]];
  if (tornParts === 0) {
    pieces.push(wrappingRibbon);
  }

  tornParts += 1;
  tearingPaper = true;
  tearButton.setAttribute('aria-disabled', 'true');
  for (const piece of pieces) {
    piece.classList.add('is-tearing');
  }
  const animations = pieces.flatMap(piece => piece.getAnimations());
  await Promise.allSettled(animations.map(animation => animation.finished));

  renderUnwrapping();
  for (const piece of pieces) {
    piece.classList.remove('is-tearing');
  }
  tearingPaper = false;
  tearButton.removeAttribute('aria-disabled');

  if (tornParts === wrappingScraps.length && unwrapping.open) {
    unwrapping.close();
    openAlbum();
  }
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

readerPrevious.addEventListener('click', () => movePhoto(-1));
readerNext.addEventListener('click', () => {
  if (currentPhoto === photos.length - 1) {
    reader.close();
  } else {
    movePhoto(1);
  }
});

reader.addEventListener('keydown', event => {
  if (reader.dataset.kind !== 'letter' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault();
    movePhoto(event.key === 'ArrowLeft' ? -1 : 1);
  }
});

readerContent.addEventListener('touchstart', event => {
  photoSwipe = reader.dataset.kind === 'letter' || event.touches.length !== 1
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

reader.addEventListener('close', () => {
  const previousChapter = scene.dataset.chapter;
  readerContent.replaceChildren();
  renderRoom();
  if (readerOpener === archiveLetter) {
    archiveLetter.focus();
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
