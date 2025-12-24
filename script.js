/*
 * script.js
 * Anima as entradas da linha do tempo quando entram na área visível da tela.
 * Utiliza Intersection Observer para adicionar a classe .show a cada entrada.
 */

document.addEventListener('DOMContentLoaded', function () {
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({ video: true })
      .then((stream) => {
        stream.getTracks().forEach((track) => track.stop());
      })
      .catch(() => {});
  }

  const passwordModal = document.getElementById('password-modal');
  const passwordInput = document.getElementById('password-input');
  const passwordSubmit = document.getElementById('password-submit');
  const passwordError = document.getElementById('password-error');
  const quizModal = document.getElementById('quiz-modal');
  const quizError = document.getElementById('quiz-error');
  const quizButtons = document.querySelectorAll('[data-quiz-answer]');
  const setModalOpen = () => {
    document.body.classList.add('modal-open');
  };
  const clearModalOpen = () => {
    const passwordOpen = passwordModal && !passwordModal.classList.contains('hidden');
    const quizOpen = quizModal && !quizModal.classList.contains('hidden');
    if (!passwordOpen && !quizOpen) {
      document.body.classList.remove('modal-open');
    }
  };
  let quizResolve = null;
  if (quizModal && quizError && quizButtons.length) {
    const button50 = quizModal.querySelector('[data-quiz-answer="50"]');
    const button55 = quizModal.querySelector('[data-quiz-answer="55"]');
    let quizPhase = 0;
    const swapAnswerButtons = () => {
      if (!button50 || !button55) {
        return;
      }
      const text50 = button50.textContent;
      button50.textContent = button55.textContent;
      button55.textContent = text50;
    };
    const updateFinalJoke = () => {
      const buttons = Array.from(quizModal.querySelectorAll('[data-quiz-answer]'));
      if (buttons.length < 3) {
        return;
      }
      buttons[0].textContent = '23';
      buttons[1].textContent = '01';
      buttons[2].textContent = '05';
      quizError.textContent = 'Eu tava brincando kkkk te amo.';
      quizPhase = 2;
      buttons.forEach((btn) => {
        btn.removeAttribute('data-quiz-answer');
        btn.addEventListener('click', () => {
          quizModal.classList.add('hidden');
          clearModalOpen();
          if (quizResolve) {
            quizResolve();
            quizResolve = null;
          }
        }, { once: true });
      });
    };
    quizButtons.forEach((button) => {
      button.addEventListener('click', () => {
        if (quizPhase === 2) {
          return;
        }
        const answer = button.getAttribute('data-quiz-answer');
        if (quizPhase === 0 && answer === '50') {
          swapAnswerButtons();
          quizError.textContent = 'ERROU??? TA DORMINDO BEBE?';
          quizPhase = 1;
          return;
        }
        if (quizPhase === 1 && button === button55) {
          updateFinalJoke();
          return;
        }
        if (answer === '55') {
          quizError.textContent = '';
          quizModal.classList.add('hidden');
          clearModalOpen();
          if (quizResolve) {
            quizResolve();
            quizResolve = null;
          }
          return;
        }
        quizError.textContent = 'Resposta incorreta. Tente novamente.';
      });
    });
  }
  if (passwordModal && passwordInput && passwordSubmit && passwordError) {
    setModalOpen();
    const unlock = () => {
      passwordModal.classList.add('hidden');
      clearModalOpen();
    };
    const checkPassword = () => {
      if (passwordInput.value.trim() === '2025') {
        passwordError.textContent = '';
        unlock();
        return;
      }
      passwordError.textContent = 'Senha incorreta. Tente novamente.';
      passwordInput.value = '';
      passwordInput.focus();
    };
    passwordSubmit.addEventListener('click', checkPassword);
    passwordInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        checkPassword();
      }
    });
    setTimeout(() => passwordInput.focus(), 0);
  }

  const entries = document.querySelectorAll('.timeline-entry');
  const bgMusic = document.getElementById('bg-music');
  const bgMusicAlt = document.getElementById('bg-music-alt');
  const muteToggle = document.getElementById('mute-toggle');

  const prepareTypewriter = (body) => {
    const elements = body.querySelectorAll('h2, p');
    elements.forEach((el) => {
      const text = el.innerHTML.replace(/<br\s*\/?>/gi, '\n');      el.dataset.fullText = text;
      el.textContent = '';
    });
    return elements;
  };
  const typeElement = (el, done) => {
    const text = el.dataset.fullText || '';
    let i = 0;
    const step = () => {
      const current = text.slice(0, i);
      el.innerHTML = current.replace(/\\n/g, '<br />');
      i += 1;
      if (i <= text.length) {
        setTimeout(step, 18);
      } else if (done) {
        done();
      }
    };
    step();
  };
  const typeSequence = (elements, index, body) => {
    if (index >= elements.length) {
      return;
    }
    const current = elements[index];
    if (current.classList.contains('loading-result')) {
      const loading = body.querySelector('.loading-dots');
      setTimeout(() => {
        if (loading) {
          loading.classList.add('is-hidden');
        }
        typeElement(current, () => typeSequence(elements, index + 1, body));
      }, 5000);
      return;
    }
    typeElement(current, () => typeSequence(elements, index + 1, body));
  };

  entries.forEach((entry) => {
    const content = entry.querySelector('.timeline-content');
    if (!content || content.querySelector('.reveal-button')) {
      return;
    }
    const body = document.createElement('div');
    body.className = 'content-body';
    while (content.firstChild) {
      body.appendChild(content.firstChild);
    }
    const typingTargets = prepareTypewriter(body);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'reveal-button';
    button.textContent = 'Clique aqui';
    button.addEventListener('click', () => {
      if (entry.classList.contains('revealed')) {
        return;
      }
      if (entry.classList.contains('quiz-entry')) {
        if (quizModal) {
          quizError.textContent = '';
          quizModal.classList.remove('hidden');
          setModalOpen();
          quizResolve = () => {
            entry.classList.add('revealed');
            if (body.dataset.typed !== 'true') {
              body.dataset.typed = 'true';
              typeSequence(typingTargets, 0, body);
            }
          };
        }
        return;
      }
      entry.classList.add('revealed');
      if (body.dataset.typed !== 'true') {
        body.dataset.typed = 'true';
        typeSequence(typingTargets, 0, body);
      }
    });
    content.appendChild(button);
    content.appendChild(body);
  });

  if (bgMusic) {
    const targetVolume = bgMusic.volume;
    const fadeDurationMs = 3000;
    let fadeStarted = false;
    let isMuted = false;
    if (muteToggle) {
      muteToggle.addEventListener('click', () => {
        isMuted = !isMuted;
        bgMusic.volume = isMuted ? 0 : targetVolume;
        if (bgMusicAlt) {
          bgMusicAlt.volume = isMuted ? 0 : targetVolume;
        }
        muteToggle.classList.toggle('is-muted', isMuted);
      });
    }
    const tryPlay = () => {
      if (!fadeStarted) {
        fadeStarted = true;
        bgMusic.volume = 0;
        if (bgMusicAlt) {
          bgMusicAlt.volume = targetVolume;
        }
      }
      bgMusic.play().then(() => {
        if (fadeStarted && bgMusic.volume === 0 && targetVolume > 0) {
          const start = performance.now();
          const fade = (now) => {
            if (isMuted) {
              bgMusic.volume = 0;
              return;
            }
            const progress = Math.min((now - start) / fadeDurationMs, 1);
            bgMusic.volume = targetVolume * progress;
            if (progress < 1) {
              requestAnimationFrame(fade);
            }
          };
          requestAnimationFrame(fade);
        }
      }).catch(() => {});
    };
    const firstMainEntries = Array.from(entries).slice(0, 7);
    firstMainEntries.forEach((entry) => {
      const button = entry.querySelector('.reveal-button');
      if (button) {
        button.addEventListener('click', tryPlay, { once: true });
      }
    });
    if (bgMusicAlt) {
      const otherEntries = Array.from(entries).slice(7);
      otherEntries.forEach((entry) => {
        const button = entry.querySelector('.reveal-button');
        if (button) {
          button.addEventListener('click', () => {
            bgMusic.pause();
            if (bgMusicAlt.paused) {
              bgMusicAlt.play().catch(() => {});
            }
            bgMusicAlt.volume = isMuted ? 0 : targetVolume;
          }, { once: true });
        }
      });
    }
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((observed) => {
      observed.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('show');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    entries.forEach((el) => observer.observe(el));
  } else {
    // fallback
    entries.forEach((el) => el.classList.add('show'));
  }
});
