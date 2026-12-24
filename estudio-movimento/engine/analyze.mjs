import { access, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

export async function openBrowser() {
  if (process.env.STUDIO_CHROME) return chromium.launch({ executablePath: process.env.STUDIO_CHROME });
  try {
    return await chromium.launch({ channel: 'chrome' });
  } catch {
    return chromium.launch();
  }
}

export async function readAnalysis(baseUrl, local, music) {
  await access(music);
  const filename = join(local, 'batidas.json');
  try {
    return JSON.parse(await readFile(filename, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const browser = await openBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(baseUrl + '/analise.html');
    const analysis = await page.evaluate(async () => {
      const { analyzeAudio } = await import('/shared/beats.mjs');
      const audio = await fetch('/guia.mp3');
      if (!audio.ok) throw new Error('Faixa guia indisponível.');
      return analyzeAudio(await audio.arrayBuffer());
    });
    await writeFile(filename, JSON.stringify(analysis));
    return analysis;
  } finally {
    await browser.close();
  }
}
