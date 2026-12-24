import { setTimeout } from 'node:timers/promises';
import { startStudio } from './server.mjs';

const args = process.argv.slice(2);
const number = args.find(value => /^[1-7]$/.test(value));
const { server, studio, origin } = await startStudio(0);
try {
  await studio.initialize(origin);
  const id = args.includes('--narracao') ? studio.active : 'base';
  if (args.includes('--narracao') && id === 'base') throw new Error('Carregue a narração pela interface primeiro.');
  const type = args.includes('--reels') ? 'reels' : 'shorts';
  const job = await studio.export(id, number ? Number(number) - 1 : null, type);
  let previous = '';
  while (job.status === 'running') {
    const state = `${Math.floor(job.progress * 100)}% · ${job.message}`;
    if (state !== previous) console.log(state);
    previous = state;
    await setTimeout(1500);
  }
  if (job.status === 'error') throw new Error(job.message);
  console.log(studio.exportDirectory(id));
} catch (error) {
  process.exitCode = 1;
  console.error(error.message);
} finally {
  server.close();
}
