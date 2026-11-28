// Headless QA for the deck: screenshots every slide, collects console errors and flags overflow.
// Usage: node tools/qa.mjs <url-without-hash> <outDir> [width height] [--live] [--slides 1,5,9] [--wait ms]
//   default mode adds ?export (still frames); --live plays animations and waits before each shot.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const base = args[0], out = args[1];
const W = +(args[2] && !args[2].startsWith('--') ? args[2] : 1920), H = +(args[3] && !args[3].startsWith('--') ? args[3] : 1080);
const live = args.includes('--live');
const only = (() => { const i = args.indexOf('--slides'); return i > -1 ? args[i + 1].split(',').map(Number) : null; })();
const wait = (() => { const i = args.indexOf('--wait'); return i > -1 ? +args[i + 1] : (live ? 6500 : 1400); })();
mkdirSync(out, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--remote-debugging-port=${port}`, `--window-size=${W},${H}`, '--hide-scrollbars',
  '--user-data-dir=' + join(out, '.profile'), '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
  '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  await sleep(250);
  try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const pg = list.find((t) => t.type === 'page'); if (pg) wsUrl = pg.webSocketDebuggerUrl; } catch {}
}
if (!wsUrl) { console.error('chrome did not start'); chrome.kill(); process.exit(1); }
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); const logs = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(`[${m.params.type}] ` + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  if (m.method === 'Runtime.exceptionThrown') logs.push('[exception] ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) logs.push(`[log ${m.params.entry.level}] ${m.params.entry.text} ${m.params.entry.url || ''}`);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
const url = base + (live ? '' : (base.includes('?') ? '&' : '?') + 'export');
await send('Page.navigate', { url: url + '#1' });
await sleep(2500);
const evalJS = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const n = await evalJS('document.querySelectorAll(".slide").length');
const report = [];
for (let i = 1; i <= n; i++) {
  if (only && !only.includes(i)) continue;
  await evalJS(`location.hash='#${i}'`);
  await sleep(wait);
  const issues = await evalJS(`(()=>{const s=document.querySelectorAll('.slide')[${i - 1}];const out=[];const sr=s.getBoundingClientRect();const k=sr.width/1920;
    s.querySelectorAll('h1,h2,h3,p,li,.card,.stat,.chip,.bub,.lead,.cap,.fig,.who,.concept,.src,svg text').forEach(el=>{
      if(el.closest('.notes')||el.closest('.poster'))return;const r=el.getBoundingClientRect();if(!r.width||!r.height)return;
      const L=(r.left-sr.left)/k,T=(r.top-sr.top)/k,R=(r.right-sr.left)/k,B=(r.bottom-sr.top)/k;
      if(L<-2||T<-2||R>1922||B>1046)out.push((el.className&&el.className.baseVal!==undefined?el.className.baseVal:el.className||el.tagName)+' "'+(el.textContent||'').trim().slice(0,40)+'" box '+[L,T,R,B].map(v=>Math.round(v)).join(','));
      if(el.scrollHeight>el.clientHeight+3&&getComputedStyle(el).overflow!=='visible')out.push('clipped '+el.className);});
    return {title:s.dataset.title,issues:out.slice(0,8)};})()`);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const file = join(out, `slide-${String(i).padStart(2, '0')}.png`);
  writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
  report.push({ i, ...issues });
}
writeFileSync(join(out, 'report.json'), JSON.stringify({ url, W, H, logs, report }, null, 1));
console.log(JSON.stringify({ slides: n, logs: logs.slice(0, 30), issues: report.filter((r) => r.issues && r.issues.length) }, null, 1));
ws.close(); chrome.kill();
