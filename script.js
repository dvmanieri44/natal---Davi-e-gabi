const tabs = [...document.querySelectorAll('[role="tab"]')];
const musicToggle = document.getElementById('music-toggle');
const firstTrack = document.getElementById('bg-music');
const secondTrack = document.getElementById('bg-music-alt');

let selectedEdition;
let activeTrack = firstTrack;
let musicPreference = 'auto';

function syncMusicButton() {
  musicToggle.setAttribute('aria-pressed', String(!activeTrack.paused));
}

function syncPlayback() {
  if (selectedEdition === tabs[0] && musicPreference === 'on') {
    activeTrack.play().catch(syncMusicButton);
  } else {
    activeTrack.pause();
  }
  syncMusicButton();
}

for (const track of [firstTrack, secondTrack]) {
  track.addEventListener('play', syncMusicButton);
  track.addEventListener('pause', syncMusicButton);
  track.addEventListener('error', syncMusicButton);
}

musicToggle.addEventListener('click', () => {
  musicPreference = activeTrack.paused ? 'on' : 'off';
  syncPlayback();
});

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
  const tab = tabs.find(option => '#' + option.getAttribute('aria-controls') === location.hash);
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

window.addEventListener('hashchange', selectEditionFromUrl);
selectEditionFromUrl();

const passwordForm = document.getElementById('password-form');
const passwordInput = document.getElementById('password-input');
const passwordError = document.getElementById('password-error');
const memories = document.getElementById('memories');

passwordForm.addEventListener('submit', event => {
  event.preventDefault();
  if (passwordInput.value.trim() !== '2025') {
    passwordError.textContent = 'Senha incorreta. Tente novamente.';
    passwordInput.setAttribute('aria-invalid', 'true');
    passwordInput.value = '';
    passwordInput.focus();
    return;
  }

  document.getElementById('edition-lock').hidden = true;
  memories.hidden = false;
  memories.querySelector('h2').focus();
});

passwordInput.addEventListener('input', () => {
  passwordInput.removeAttribute('aria-invalid');
  passwordError.textContent = '';
});

const quizDialog = document.getElementById('quiz-dialog');
const quizMemory = document.getElementById('quiz-memory');
const quizMessage = document.getElementById('quiz-message');
const quizButtons = [...quizDialog.querySelectorAll('button')];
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
    content.hidden = true;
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
