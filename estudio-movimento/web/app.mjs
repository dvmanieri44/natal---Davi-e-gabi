import { createRenderer } from '/shared/renderer.mjs';
import { clamp } from '/shared/project.mjs';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const position = $('position');
const audio = $('audio');
const play = $('play');
const stageHit = $('stage-hit');
const safe = $('safe');
const voice = $('voice-file');
const all = $('export-all');
const exportButtons = [...document.querySelectorAll('[data-export]')];
const switchButtons = [...document.querySelectorAll('[data-audio]')];
const posters = [3.4, 4.4, 16.5, 19.7, 8.5, 7.4, 24.8];
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const fmt = seconds => {
  const count = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(count / 60)).padStart(2, '0')}:${String(count % 60).padStart(2, '0')}`;
};

let project;
let active = 'base';
let currentClip;
let mode = 'shorts';
let render;
let raf = 0;
let previewTime = 0;
let voiceTask = null;
let activeExport = null;

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'A operação falhou.');
  return data;
}

function setTime(time, { showPoster = false } = {}) {
  if (!currentClip || !render) return;
  previewTime = clamp(time, 0, currentClip.duration);
  position.value = previewTime;
  const display = fmt(previewTime) + ' / ' + fmt(currentClip.duration + 0.001);
  if ($('time').textContent !== display) {
    const total = document.createElement('span');
    total.textContent = '/ ' + fmt(currentClip.duration + 0.001);
    $('time').replaceChildren(document.createTextNode(fmt(previewTime) + ' '), total);
  }
  render(showPoster ? Math.min(currentClip.duration * 0.84, posters[currentClip.index] * currentClip.duration / 30) : previewTime);
}

function showPlaying(playing) {
  play.classList.toggle('is-playing', playing);
  play.setAttribute('aria-label', playing ? 'Pausar' : 'Reproduzir');
  stageHit.setAttribute('aria-label', playing ? 'Pausar prévia' : 'Reproduzir prévia');
}

function tick() {
  if (audio.paused) return;
  setTime(audio.currentTime);
  raf = requestAnimationFrame(tick);
}

function setAudioSource(keepTime = false) {
  if (!currentClip) return;
  const time = keepTime ? previewTime : 0;
  audio.src = `/audio/${project.id}/${currentClip.index}/${mode}.m4a`;
  audio.currentTime = time;
}

async function togglePlayback() {
  if (!currentClip) return;
  if (!audio.paused) {
    audio.pause();
    return;
  }
  await startPlayback();
}

async function startPlayback() {
  if (!audio.getAttribute('src')) setAudioSource(true);
  $('playback-status').textContent = '';
  if (previewTime >= currentClip.duration - 0.015) {
    audio.currentTime = 0;
    setTime(0);
  }
  try {
    await audio.play();
  } catch (error) {
    if (error.name !== 'AbortError') $('playback-status').textContent = 'Não foi possível reproduzir o áudio da prévia.';
  }
}

audio.addEventListener('playing', () => {
  cancelAnimationFrame(raf);
  showPlaying(true);
  tick();
});
audio.addEventListener('pause', () => {
  cancelAnimationFrame(raf);
  showPlaying(false);
});
audio.addEventListener('ended', () => {
  showPlaying(false);
  setTime(currentClip.duration);
});
play.addEventListener('click', togglePlayback);
stageHit.addEventListener('click', togglePlayback);
position.addEventListener('input', () => {
  if (!currentClip) return;
  setTime(Number(position.value));
  if (!audio.getAttribute('src')) setAudioSource(true);
  else audio.currentTime = previewTime;
});
safe.addEventListener('click', () => {
  const show = safe.getAttribute('aria-pressed') !== 'true';
  safe.setAttribute('aria-pressed', String(show));
  safe.setAttribute('aria-label', `${show ? 'Ocultar' : 'Mostrar'} guias de área segura`);
  $('safe-overlay').hidden = !show;
});

for (const button of switchButtons) {
  button.addEventListener('click', () => {
    if (mode === button.dataset.audio) return;
    const playing = !audio.paused;
    mode = button.dataset.audio;
    for (const choice of switchButtons) choice.setAttribute('aria-pressed', String(choice === button));
    if (audio.getAttribute('src')) setAudioSource(true);
    if (playing) void startPlayback();
  });
}

function select(index) {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  currentClip = project.clips[index];
  render = createRenderer(stage.getContext('2d'), currentClip, makeCanvas);
  $('preview-heading').textContent = currentClip.episode.title;
  $('episode-number').textContent = String(index + 1).padStart(2, '0');
  position.max = currentClip.duration;
  $('seek-marks').replaceChildren(...currentClip.beats.filter(beat => beat.strength > 0.55).map(beat => {
    const line = document.createElement('i');
    line.style.left = (100 * beat.t / currentClip.duration) + '%';
    return line;
  }));
  for (const [listIndex, button] of [...document.querySelectorAll('.episode-item')].entries()) {
    if (listIndex === index) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
  const voiceLink = $('voice-download');
  voiceLink.hidden = !currentClip.voice;
  voiceLink.href = currentClip.voice ? `/vozes/${project.id}/voz-${index + 1}.wav` : '#';
  voiceLink.textContent = `Baixar Voz ${index + 1} (.wav)`;
  setTime(0, { showPoster: true });
}

function showProject(data) {
  const index = currentClip?.index ?? 0;
  project = data;
  active = data.active;
  const list = $('episode-list');
  list.replaceChildren(...project.clips.map(clip => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'episode-item';
    const poster = makeCanvas(90, 160);
    poster.setAttribute('aria-hidden', 'true');
    createRenderer(poster.getContext('2d'), clip, makeCanvas)(
      Math.min(clip.duration * 0.84, posters[clip.index] * clip.duration / 30));
    const info = document.createElement('span');
    const name = document.createElement('b');
    name.textContent = clip.episode.title;
    const data = document.createElement('small');
    const mark = document.createElement('span');
    mark.textContent = clip.voice ? `Voz ${clip.index + 1}` : String(clip.index + 1).padStart(2, '0');
    const duration = document.createElement('span');
    duration.textContent = fmt(clip.duration + 0.001);
    data.append(mark, duration);
    info.append(name, data);
    button.append(poster, info);
    button.addEventListener('click', () => select(clip.index));
    item.append(button);
    return item;
  }));
  const { analysis } = project;
  const count = analysis.beats.filter(beat => beat.t >= analysis.offset && beat.t < analysis.offset + 30).length;
  $('track-state').textContent = `${count} transientes`;
  $('track-start').textContent = fmt(analysis.offset);
  $('track-end').textContent = fmt(analysis.offset + 30);
  $('waveform').replaceChildren(...analysis.peaks.filter((_, i) => i % 2 === 0).map(peak => {
    const line = document.createElement('i');
    line.style.height = `${Math.round(3 + peak * 29)}px`;
    return line;
  }));
  const baseToggle = $('base-toggle');
  baseToggle.hidden = active === 'base';
  baseToggle.textContent = project.recording ? 'Ver base' : 'Ver narração';
  $('voice-explanation').textContent = project.recording ?
    project.recording.name + ' · 7 vozes com legendas' : 'Grave os sete trechos em um arquivo, com pausas acima de 1,8 s entre eles.';
  exportButtons[0].querySelector('small').textContent = project.recording ? 'Música, voz e efeitos' : 'Com música e efeitos';
  exportButtons[1].querySelector('small').textContent = project.recording ? 'Voz e efeitos' : 'Efeitos, sem música';
  select(index);
  for (const element of [play, position, all, ...exportButtons]) element.disabled = Boolean(activeExport && element !== play && element !== position);
}

function showStatus(id, message, failed = false) {
  const element = $(id);
  element.hidden = !message;
  element.textContent = message;
  element.classList.toggle('error', failed);
}

async function waitJob(job, onProgress) {
  let status = job;
  while (status.status === 'running') {
    onProgress(status);
    await sleep(900);
    status = await request('/api/tarefas/' + status.id);
  }
  if (status.status === 'error') throw new Error(status.message);
  return status;
}

async function watchVoice(job) {
  if (voiceTask) return;
  voiceTask = job.id;
  voice.disabled = true;
  try {
    const status = await waitJob(job, state => showStatus('voice-status', state.message));
    showProject(await request('/api/projeto'));
    showStatus('voice-status', status.message);
  } catch (error) {
    showStatus('voice-status', error.message, true);
  } finally {
    voiceTask = null;
    voice.disabled = false;
    voice.value = '';
  }
}

voice.addEventListener('change', async () => {
  const file = voice.files[0];
  if (!file) return;
  voice.disabled = true;
  showStatus('voice-status', 'Recebendo a narração…');
  try {
    const job = await request('/api/narracao', { method: 'POST', body: file,
      headers: { 'X-Narration-Name': encodeURIComponent(file.name) } });
    await watchVoice(job);
  } catch (error) {
    voice.disabled = false;
    voice.value = '';
    showStatus('voice-status', error.message, true);
  }
});

$('base-toggle').addEventListener('click', async () => {
  const target = project.recording ? 'base' : active;
  try { showProject(await request('/api/projeto?id=' + target)); }
  catch (error) { showStatus('voice-status', error.message, true); }
});

async function exportVideos(index, type) {
  if (activeExport || !project) return;
  activeExport = true;
  for (const button of [all, ...exportButtons]) button.disabled = true;
  $('export-feedback').hidden = false;
  const link = $('export-download');
  link.hidden = true;
  const progress = $('export-progress');
  progress.hidden = false;
  progress.value = 0;
  showStatus('export-status', 'Preparando exportação…');
  try {
    const job = await request('/api/exportar', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: project.id, index, type }) });
    const state = await waitJob(job, update => {
      progress.value = Math.min(0.99, update.progress);
      showStatus('export-status', `${Math.floor(update.progress * 100)}% · ${update.message}`);
    });
    progress.value = 1;
    showStatus('export-status', index === null ? 'Pacote com 14 MP4 pronto.' : 'MP4 pronto.');
    link.href = state.url;
    link.hidden = false;
    link.click();
  } catch (error) {
    progress.hidden = true;
    showStatus('export-status', error.message, true);
  } finally {
    activeExport = null;
    for (const button of [all, ...exportButtons]) button.disabled = false;
  }
}

all.addEventListener('click', () => exportVideos(null, null));
for (const button of exportButtons) button.addEventListener('click', () => exportVideos(currentClip.index, button.dataset.export));

try {
  const data = await request('/api/projeto');
  showProject(data);
  if (data.voiceJob?.status === 'running') void watchVoice(data.voiceJob);
} catch (error) {
  $('track-state').textContent = 'Indisponível';
  $('preview-heading').textContent = 'O projeto não carregou';
  showStatus('voice-status', error.message, true);
}
