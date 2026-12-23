import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { Studio, music, root, variants } from './engine/studio.mjs';

function json(res, body, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.zip': 'application/zip', '.wav': 'audio/wav',
};

async function file(req, res, path, downloadName) {
  let info;
  try { info = await stat(path); } catch (error) {
    if (error.code === 'ENOENT') return json(res, { error: 'Arquivo indisponível.' }, 404);
    throw error;
  }
  const headers = { 'Content-Type': MIME[extname(path)] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes' };
  if (downloadName) headers['Content-Disposition'] = `attachment; filename="${downloadName}"`;
  let start = 0, end = info.size - 1;
  let status = 200;
  if (req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, info.size - Number(match[2]));
      end = match[1] && match[2] ? Math.min(end, Number(match[2])) : end;
    }
    if (!match || start > end || start >= info.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
      return;
    }
    headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
    status = 206;
  }
  headers['Content-Length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !info.size) return res.end();
  const reader = createReadStream(path, { start, end });
  res.on('close', () => reader.destroy());
  reader.on('error', () => res.destroy());
  reader.pipe(res);
}

async function body(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk.toString();
    if (text.length > 8192) throw new Error('Dados além do limite.');
  }
  return JSON.parse(text || '{}');
}

export async function startStudio(port = 4317) {
  const studio = new Studio();
  let origin;
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://127.0.0.1').pathname;
      const method = req.method;
      if (method === 'POST' && req.headers.origin && req.headers.origin !== origin &&
          req.headers.origin !== origin.replace('127.0.0.1', 'localhost')) {
        return json(res, { error: 'Abra o estúdio no endereço local.' }, 403);
      }
      if (path === '/api/estado' && method === 'GET') return json(res, { name: 'estudio-movimento' });
      if (path === '/analise.html') {
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        return res.end('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Análise da faixa guia</title></html>');
      }
      if (path === '/guia.mp3') return await file(req, res, music);
      if (path === '/' || ['/app.mjs', '/style.css'].includes(path)) {
        return await file(req, res, join(root, 'web', path === '/' ? 'index.html' : path.slice(1)));
      }
      if (/^\/shared\/[a-z-]+\.mjs$/.test(path)) return await file(req, res, join(root, path.slice(1)));
      await studio.initialize(origin);
      if (path === '/api/projeto' && method === 'GET') {
        const query = new URL(req.url, origin).searchParams;
        const id = query.get('id') || studio.active;
        return json(res, { ...await studio.project(id), active: studio.active, voiceJob: studio.voiceJob });
      }
      if (path === '/api/narracao' && method === 'POST') {
        const name = decodeURIComponent(req.headers['x-narration-name'] ?? '');
        return json(res, await studio.upload(req, name), 202);
      }
      if (path === '/api/exportar' && method === 'POST') {
        const { id, index = null, type = null } = await body(req);
        return json(res, await studio.export(id, index, type), 202);
      }
      const job = /^\/api\/tarefas\/([a-f0-9-]{36})$/.exec(path);
      if (job) {
        const result = studio.jobs.get(job[1]);
        return result ? json(res, result) : json(res, { error: 'Processamento indisponível.' }, 404);
      }
      const audio = /^\/audio\/(base|[a-f0-9-]{36})\/([0-6])\/(shorts|reels)\.m4a$/.exec(path);
      if (audio && Object.hasOwn(variants, audio[3])) {
        const { clips } = await studio.project(audio[1]);
        const work = await studio.audio(audio[1], clips[Number(audio[2])]);
        return await file(req, res, join(work, audio[3] + '.m4a'));
      }
      const voice = /^\/vozes\/([a-f0-9-]{36})\/(voz-[1-7]\.wav)$/.exec(path);
      if (voice) {
        await studio.recording(voice[1]);
        return await file(req, res, join(studio.voiceDirectory(voice[1]), voice[2]), voice[2]);
      }
      const output = /^\/arquivos\/(base|[a-f0-9-]{36})\/(video[1-7]_(?:shorts_com_musica|reels_sem_musica)\.mp4|estudio-movimento-14-videos\.zip)$/.exec(path);
      if (output) {
        await studio.recording(output[1]);
        return await file(req, res, join(studio.exportDirectory(output[1]), output[2]), output[2]);
      }
      json(res, { error: 'Página indisponível.' }, 404);
    } catch (error) {
      if (!res.headersSent && !res.destroyed) json(res, { error: error.message }, 400);
      else res.destroy();
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
  return { server, studio, origin };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.STUDIO_PORT ?? 4317);
  const open = process.argv.includes('--abrir');
  let origin;
  try {
    ({ origin } = await startStudio(port));
  } catch (error) {
    if (!open || error.code !== 'EADDRINUSE') throw error;
    origin = `http://127.0.0.1:${port}`;
    const state = await fetch(origin + '/api/estado', { signal: AbortSignal.timeout(2000) }).then(res => res.json());
    if (state.name !== 'estudio-movimento') throw error;
  }
  console.log(`Estúdio Movimento disponível em ${origin}`);
  if (open && process.platform === 'win32') {
    const browser = spawn('explorer.exe', [origin], { detached: true, stdio: 'ignore' });
    browser.on('error', () => console.log(`Abra ${origin} no navegador.`));
    browser.unref();
  }
}
