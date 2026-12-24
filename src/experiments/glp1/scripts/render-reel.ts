/**
 * Renders the reel's clips to MP4, 1080 by 1920, with Chrome and ffmpeg. The dev server has to be running.
 *
 *   bun src/experiments/glp1/scripts/render-reel.ts                 all scenes at their rough lengths
 *   bun src/experiments/glp1/scripts/render-reel.ts lcells=38.5     one scene, at the length of the voice
 *
 * The page's clock is taken over, so that every frame is exact however long it takes to draw.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCENES = ['pen', 'molecules', 'lcells', 'digestion', 'bread'];
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SITE = process.env.SITE ?? 'http://localhost:4329';
const FPS = 30;
const OUT = 'reel-clips';

/** Stands in for the browser's clock and frames, and moves only when told to. */
const CLOCK = `{
  let time = 0, queue = [], next = 1;
  performance.now = () => time;
  window.requestAnimationFrame = (run) => { queue.push([next, run]); return next++; };
  window.cancelAnimationFrame = (id) => { queue = queue.filter(([n]) => n !== id); };
  window.__step = (ms) => { time += ms; const now = queue; queue = []; for (const [, run] of now) run(time); };
}`;

async function main() {
  const wanted = process.argv.slice(2).map((arg) => { const [scene, seconds] = arg.split('='); return { scene, seconds: Number(seconds) || 0 }; });
  const clips = wanted.length ? wanted : SCENES.map((scene) => ({ scene, seconds: 0 }));
  for (const { scene } of clips) if (!SCENES.includes(scene)) throw new Error(`Unknown scene ${scene}. There are: ${SCENES.join(', ')}`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, '.gitignore'), '*\n');

  const profile = mkdtempSync(join(tmpdir(), 'reel-'));
  const chrome = Bun.spawn([CHROME, '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=metal', '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdout: 'ignore', stderr: 'ignore' });
  try {
    const portFile = join(profile, 'DevToolsActivePort');
    for (let i = 0; !existsSync(portFile) && i < 200; i++) await Bun.sleep(50);
    const port = readFileSync(portFile, 'utf8').split('\n')[0];
    const pages: { type: string; webSocketDebuggerUrl: string }[] = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as never;
    const socket = new WebSocket(pages.find((p) => p.type === 'page')!.webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
    let id = 0;
    const waiting = new Map<number, (message: any) => void>();
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      if (message.method === 'Runtime.exceptionThrown') console.error(message.params.exceptionDetails.exception?.description);
      waiting.get(message.id)?.(message);
    };
    const send = (method: string, params: object = {}) => new Promise<any>((done, fail) => {
      const n = ++id;
      waiting.set(n, (message) => { waiting.delete(n); message.error ? fail(new Error(`${method}: ${message.error.message}`)) : done(message.result); });
      socket.send(JSON.stringify({ id: n, method, params }));
    });
    const evaluate = async (expression: string) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 540, height: 960, deviceScaleFactor: 2, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });

    for (const { scene, seconds } of clips) {
      await send('Page.navigate', { url: `${SITE}/glp1-reel/?render&scene=${scene}${seconds ? `&seconds=${seconds}` : ''}` });
      let ready = false;
      for (let i = 0; !ready && i < 600; i++) {
        await Bun.sleep(100);
        ready = await evaluate('window.__step?.(16), !!window.reel');
      }
      if (!ready) throw new Error(`${scene} did not load. Is the dev server running at ${SITE}?`);
      const length: number = await evaluate('window.reel.seconds');
      // `STILLS=0.2,0.9` saves those moments of each clip as pictures instead, to look at.
      if (process.env.STILLS) {
        const shares = process.env.STILLS.split(',').map(Number);
        let at = 0;
        // Stepped there, since some things build up over time.
        for (const share of shares) {
          while (at < share * length) await evaluate(`window.reel.frame(${(at += 0.1)}), window.__step(100)`);
          const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
          writeFileSync(join(OUT, `${scene}-${share}.jpg`), Buffer.from(data, 'base64'));
        }
        console.log(`${scene}: ${shares.length} stills`);
        continue;
      }
      const file = join(OUT, `${scene}.mp4`);
      const ffmpeg = Bun.spawn(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', file], { stdin: 'pipe' });
      // The first picture settles the camera before anything is kept.
      for (let i = 0; i < 3; i++) await evaluate('window.reel.frame(0), window.__step(16)');
      const frames = Math.round(length * FPS);
      for (let f = 0; f < frames; f++) {
        await evaluate(`window.reel.frame(${f / FPS}), window.__step(${1000 / FPS})`);
        const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
        ffmpeg.stdin.write(Buffer.from(data, 'base64'));
        await ffmpeg.stdin.flush();
      }
      ffmpeg.stdin.end();
      if (await ffmpeg.exited) throw new Error(`ffmpeg failed on ${scene}`);
      console.log(`${file}  ${length} s`);
    }
    socket.close();
  } finally {
    chrome.kill();
    await chrome.exited;
    rmSync(profile, { recursive: true, force: true });
  }
}

await main();
