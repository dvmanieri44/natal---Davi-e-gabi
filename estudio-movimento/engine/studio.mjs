import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, extname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { Worker } from 'node:worker_threads';
import yazl from 'yazl';
import { makeProject } from '../shared/project.mjs';
import { readAnalysis } from './analyze.mjs';
import { mixAudio } from './audio.mjs';
import { ffmpeg, run } from './process.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const local = resolve(process.env.STUDIO_DATA || join(root, '.local'));
export const music = process.env.STUDIO_MUSIC || join(local, 'media', 'guia.mp3');
const outputRoot = resolve(process.env.STUDIO_OUTPUT || join(root, 'exportacoes'));
export const variants = {
  shorts: 'shorts_com_musica',
  reels: 'reels_sem_musica',
};

export const filename = (index, type) => `video${index + 1}_${variants[type]}.mp4`;
const zipName = 'estudio-movimento-14-videos.zip';
const python = process.env.STUDIO_PYTHON || 'python';

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function render(project, output, progress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./video-worker.mjs', import.meta.url), {
      workerData: { project, path: output },
    });
    worker.on('message', progress);
    worker.on('error', reject);
    worker.on('exit', code => code === 0 ? resolve() : reject(new Error(`Renderização interrompida com código ${code}.`)));
  });
}

class RenderQueue {
  pending = [];
  running = 0;
  limit = Math.max(1, Math.min(4, Number(process.env.STUDIO_WORKERS) || 2));

  add(work) {
    return new Promise((resolve, reject) => {
      this.pending.push({ work, resolve, reject });
      this.next();
    });
  }

  next() {
    if (this.running >= this.limit || this.pending.length === 0) return;
    const { work, resolve, reject } = this.pending.shift();
    this.running++;
    Promise.resolve().then(work).then(resolve, reject).finally(() => {
      this.running--;
      this.next();
    });
    this.next();
  }
}

export class Studio {
  jobs = new Map();
  recordings = new Map();
  mixing = new Map();
  rendering = new Map();
  queue = new RenderQueue();
  active = 'base';
  voiceJob = null;
  ready = null;

  initialize(url) {
    this.ready ??= this.load(url).catch(error => {
      this.ready = null;
      throw error;
    });
    return this.ready;
  }

  async load(url) {
    await mkdir(local, { recursive: true });
    const active = join(local, 'narracao-ativa.txt');
    if (await exists(active)) {
      const id = (await readFile(active, 'utf8')).trim();
      if (/^[a-f0-9-]{36}$/.test(id)) {
        await this.recording(id);
        this.active = id;
      }
    }
    this.analysis = await readAnalysis(url, local, music);
  }

  voiceDirectory(id) {
    return join(local, 'narracoes', id);
  }

  async recording(id) {
    if (id === 'base') return null;
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Projeto inválido.');
    if (!this.recordings.has(id)) {
      const path = join(this.voiceDirectory(id), 'narracao.json');
      if (!await exists(path)) throw new Error('Narração indisponível.');
      this.recordings.set(id, JSON.parse(await readFile(path, 'utf8')));
    }
    return this.recordings.get(id);
  }

  async upload(stream, suppliedName) {
    if (this.voiceJob?.status === 'running') throw new Error('A narração anterior ainda está sendo processada.');
    const name = basename(suppliedName);
    const ext = extname(name).toLowerCase();
    if (!['.mp3', '.wav', '.m4a'].includes(ext)) throw new Error('Selecione um arquivo MP3, WAV ou M4A.');
    const id = randomUUID();
    const job = { status: 'running', id, progress: 0, message: 'Analisando pausas e preparando a transcrição…' };
    this.voiceJob = job;
    this.jobs.set(id, job);
    const directory = this.voiceDirectory(id);
    const source = join(directory, 'fonte' + ext);
    try {
      await mkdir(directory, { recursive: true });
      let length = 0;
      await pipeline(stream, new Transform({
        transform(chunk, encoding, done) {
          length += chunk.length;
          done(length <= 256 * 1024 ** 2 ? null : new Error('O arquivo excede 256 MB.'), chunk);
        },
      }), createWriteStream(source, { flags: 'wx' }));
      if (!length) throw new Error('O arquivo de narração está vazio.');
    } catch (error) {
      job.status = 'error';
      job.message = error.message;
      throw error;
    }
    this.transcribe(id, source, directory, name, job);
    return job;
  }

  async transcribe(id, source, directory, name, job) {
    try {
      const child = await import('node:child_process');
      await new Promise((resolve, reject) => {
        const proc = child.spawn(python, ['-X', 'utf8', join(root, 'engine', 'narration.py'), source, directory, name],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        let stderr = '';
        proc.stdout.on('data', chunk => {
          const output = chunk.toString();
          for (const match of output.matchAll(/Voz (\d)\/7/g)) {
            job.progress = Number(match[1]) / 7;
            job.message = `Transcrição de ${match[1]} de 7 vozes concluída.`;
          }
        });
        proc.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-12000); });
        proc.on('error', reject);
        proc.on('close', code => code === 0 ? resolve() : reject(new Error(stderr.trim().split(/\r?\n/).filter(Boolean).at(-1) ||
          'Falha ao transcrever. Confira o Python e o faster-whisper.')));
      });
      await this.recording(id);
      const active = join(local, 'narracao-ativa.txt');
      await writeFile(active + '.tmp', id);
      await rename(active + '.tmp', active);
      this.active = id;
      job.status = 'done';
      job.message = 'Sete vozes separadas e legendadas.';
    } catch (error) {
      job.status = 'error';
      job.message = error.message;
    }
  }

  async project(id) {
    const recording = await this.recording(id);
    return { id, recording, analysis: this.analysis, clips: makeProject(this.analysis, recording) };
  }

  exportDirectory(id) {
    return join(outputRoot, id === 'base' ? 'base-musical' : 'narracao-' + id);
  }

  audioDirectory(id, index) {
    return join(local, 'renders', id, String(index + 1));
  }

  async audio(id, project) {
    const directory = this.audioDirectory(id, project.index);
    const key = `${id}/${project.index}`;
    if (!this.mixing.has(key)) {
      const task = (async () => {
        await mkdir(directory, { recursive: true });
        if (!await exists(join(directory, 'shorts.m4a')) || !await exists(join(directory, 'reels.m4a'))) {
          await mixAudio(project, music, this.voiceDirectory(id), directory);
        }
        return directory;
      })();
      this.mixing.set(key, task);
      task.finally(() => this.mixing.delete(key)).catch(() => {});
    }
    return this.mixing.get(key);
  }

  video(id, project, progress) {
    const key = `${id}/${project.index}`;
    if (this.rendering.has(key)) return this.rendering.get(key);
    const promise = this.queue.add(async () => {
      const work = await this.audio(id, project);
      const video = join(work, 'image.mp4');
      if (!await exists(video)) {
        const temp = join(work, 'image.tmp.mp4');
        await render(project, temp, progress);
        await rename(temp, video);
      }
      const directory = this.exportDirectory(id);
      await mkdir(directory, { recursive: true });
      for (const type of Object.keys(variants)) {
        const path = join(directory, filename(project.index, type));
        if (await exists(path)) continue;
        const temp = path + '.tmp.mp4';
        await run(ffmpeg, ['-hide_banner', '-v', 'error', '-y', '-i', video, '-i', join(work, type + '.m4a'),
          '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', '-movflags', '+faststart', temp]);
        await rename(temp, path);
      }
      progress(1);
    });
    this.rendering.set(key, promise);
    promise.finally(() => this.rendering.delete(key)).catch(() => {});
    return promise;
  }

  async zip(id) {
    const folder = this.exportDirectory(id);
    const final = join(folder, zipName);
    if (await exists(final)) return;
    const zip = new yazl.ZipFile();
    for (let index = 0; index < 7; index++) {
      for (const type of Object.keys(variants)) {
        const name = filename(index, type);
        zip.addFile(join(folder, name), name, { compress: false });
      }
    }
    const temp = final + '.tmp-' + randomUUID();
    const finished = pipeline(zip.outputStream, createWriteStream(temp));
    zip.end();
    await finished;
    await rename(temp, final);
  }

  async export(id, index, type) {
    const { clips } = await this.project(id);
    if (index !== null && (!Number.isInteger(index) || index < 0 || index > 6 || !Object.hasOwn(variants, type))) {
      throw new Error('Selecione uma versão para exportar.');
    }
    const key = `export/${id}/${index ?? 'all'}/${type ?? 'all'}`;
    const previous = this.jobs.get(key);
    if (previous && previous.status !== 'error') return previous;
    const selected = index === null ? clips : [clips[index]];
    const job = { id: randomUUID(), progress: 0, status: 'running', message: 'Codificando em 1080 × 1920…' };
    this.jobs.set(job.id, job);
    this.jobs.set(key, job);
    const progress = Array(selected.length).fill(0);
    Promise.allSettled(selected.map((clip, i) => this.video(id, clip, amount => {
      progress[i] = amount;
      job.progress = progress.reduce((total, value) => total + value, 0) / progress.length;
    }))).then(async results => {
      const failure = results.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
      if (index === null) {
        job.message = 'Organizando os 14 MP4 no ZIP…';
        await this.zip(id);
      }
      job.progress = 1;
      job.status = 'done';
      job.message = 'Pronto para baixar.';
      job.url = `/arquivos/${id}/${index === null ? zipName : filename(index, type)}`;
    }).catch(error => {
      job.status = 'error';
      job.message = error.message;
    });
    return job;
  }
}
