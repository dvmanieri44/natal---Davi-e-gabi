import { parentPort, workerData } from 'node:worker_threads';
import { createCanvas } from '@napi-rs/canvas';
import { FPS, HEIGHT, WIDTH } from '../shared/project.mjs';
import { createRenderer } from '../shared/renderer.mjs';
import { encodeFrames } from './process.mjs';

const { project, path } = workerData;
const canvas = createCanvas(WIDTH, HEIGHT);
const draw = createRenderer(canvas.getContext('2d'), project, createCanvas);
const frameCount = Math.round(project.duration * FPS);

await encodeFrames(path, ['-hide_banner', '-v', 'error', '-y', '-threads', '2', '-filter_threads', '2',
  '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${WIDTH}x${HEIGHT}`, '-framerate', String(FPS), '-i', 'pipe:0',
  '-an', '-c:v', 'libx264', '-threads', '3', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p',
  '-profile:v', 'high', '-level:v', '4.2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-vf', 'scale=out_color_matrix=bt709', '-movflags', '+faststart'], frameCount, frame => {
  draw(frame / FPS);
  if (frame % 90 === 0) parentPort.postMessage(frame / frameCount);
  return canvas.data();
});
parentPort.postMessage(1);
