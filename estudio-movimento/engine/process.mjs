import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { unlink } from 'node:fs/promises';

export const ffmpeg = process.env.STUDIO_FFMPEG || 'ffmpeg';

export function run(command, args, { onErrorLine, input } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    const stdout = [];
    let stderr = '';
    child.stdout.on('data', data => stdout.push(data));
    child.stderr.on('data', data => {
      stderr = (stderr + data.toString()).slice(-16000);
      onErrorLine?.(data.toString());
    });
    if (input) {
      child.stdin.on('error', error => { if (error.code !== 'EPIPE') reject(error); });
      child.stdin.end(input);
    }
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(Buffer.concat(stdout)) :
      reject(new Error(`${command} terminou com código ${code}. ${stderr.trim()}`)));
  });
}

export async function encodeFrames(path, args, frameCount, nextFrame) {
  const child = spawn(ffmpeg, [...args, path], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-8000); });
  let pipeError;
  child.stdin.on('error', error => { pipeError = error; });
  const closed = once(child, 'close');
  closed.catch(() => {});
  try {
    for (let frame = 0; frame < frameCount; frame++) {
      if (pipeError) throw pipeError;
      const data = nextFrame(frame);
      if (!child.stdin.write(data)) await once(child.stdin, 'drain');
    }
    child.stdin.end();
    const [code] = await closed;
    if (code !== 0) throw new Error('Falha na codificação H.264.');
  } catch (error) {
    child.kill();
    await closed.catch(() => {});
    await unlink(path).catch(() => {});
    throw new Error([error.message, stderr.trim()].filter(Boolean).join(' '));
  }
}
