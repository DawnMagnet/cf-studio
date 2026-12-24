// The background side of cph-ng (https://github.com/langningchen/cph-ng).
// Download: problems are POSTed to its router in Competitive Companion's format.
// Submit: we connect to the router as its "browser" (the role of the cph-ng-submit
// extension) and open Codeforces' submit page for each request; cph-submit.ts fills it in.
import { t } from './lang';
import { http } from './net';
import { parseProblemUrl } from './refs';
import { loadSettings, type CompanionProblem, type CphRequest, type CphStatus, type CphSubmission } from './shared';

let socket: WebSocket | null = null;
let socketPort = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let delay = 3000;
let status: CphStatus = { enabled: true, connected: false, active: false, error: '' };

let watcher: ((s: CphStatus) => void) | undefined;
const changed = () => watcher?.(status);

/** The userscript shows the connection in the userscript manager's menu. */
export function watchCphStatus(fn: (s: CphStatus) => void) {
  watcher = fn;
  changed();
}

/** A click on that menu entry: take over the submissions, or try connecting right now. */
export function cphMenuClick() {
  if (status.connected) socket?.send('42["setActive"]');
  else {
    delay = 3000;
    disconnect();
    connect();
  }
}

/** Extension only: a mark on the toolbar icon, since there is no page to show a message on. */
function badge(error: string) {
  status.error = error;
  chrome.action?.setBadgeText({ text: error ? '!' : '' });
  chrome.action?.setTitle({ title: error || t('CF Studio 设置') });
  changed();
}

function disconnect() {
  clearTimeout(retry);
  const old = socket;
  socket = null;
  old?.close();
  status.connected = status.active = false;
  changed();
}

async function connect() {
  const { cphListen, cphPort } = await loadSettings();
  status.enabled = cphListen;
  if (!cphListen) return disconnect();
  if (socket && socketPort === cphPort && socket.readyState <= WebSocket.OPEN) return;
  disconnect();
  socketPort = cphPort;
  // The router speaks Socket.IO. Over a plain WebSocket that is a few one-line packets:
  // "0" open, "40" join, "2"/"3" ping/pong, "42[event, data]".
  const ws = new WebSocket(`ws://localhost:${cphPort}/ws/?EIO=4&transport=websocket&type=browser`);
  socket = ws;
  ws.onmessage = ({ data }) => {
    if (socket !== ws) return;
    const text = String(data);
    // Pings arrive every 25 s, which also keeps the service worker alive while connected.
    if (text === '2') ws.send('3');
    else if (text.startsWith('0')) ws.send('40');
    else if (text.startsWith('40')) {
      status.connected = true;
      delay = 3000;
      changed();
    } else if (text.startsWith('42')) {
      const [event, payload] = JSON.parse(text.slice(2));
      if (event === 'status') {
        status.active = !!payload.isActive;
        changed();
      }
      if (event === 'submitRequest') submitRequest(payload).catch((e) => badge(String(e?.message ?? e)));
    }
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    disconnect();
    // VS Code is usually not running: back off, the alarm and page loads retry too.
    retry = setTimeout(connect, delay);
    delay = Math.min(delay * 2, 10_000);
  };
}

async function submitRequest({ url, sourceCode }: CphSubmission) {
  const target = new URL(url);
  const ref = /(^|\.)codeforces\.com$/.test(target.hostname) && parseProblemUrl(target.pathname);
  if (!ref) throw new Error(t('CF Studio 只能提交 Codeforces 题目，收到的是 {0}', url));
  badge('');
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ [`cph:pending:${id}`]: { ref, sourceCode, at: Date.now() } });
  const page = ref.base === '/problemset' ? '/problemset/submit' : `${ref.base}/submit`;
  // The code stays in extension storage; the address only carries the key to it.
  await chrome.tabs.create({ url: `${target.origin}${page}#cfs-cph=${id}`, active: true });
}

async function send(problems: CompanionProblem[]) {
  const { cphPort } = await loadSettings();
  const batch = { id: crypto.randomUUID(), size: problems.length };
  for (const problem of problems) {
    const res = await http(`http://localhost:${cphPort}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...problem, batch }),
    }).catch(() => {
      throw new Error(t('连不上 cph-ng（localhost:{0}）：请先在 VS Code 中启用 CPH-NG', cphPort));
    });
    if (!res.ok) throw new Error(t('cph-ng 返回 HTTP {0}', res.status));
  }
  connect();
}

chrome.runtime.onMessage.addListener((msg: CphRequest, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (msg.type === 'cph-wake') {
    connect();
    return;
  }
  if (msg.type === 'cph-send') {
    send(msg.problems).then(
      () => reply({ ok: true }),
      (e) => reply({ ok: false, error: String(e?.message ?? e) }),
    );
    return true;
  }
  if (msg.type === 'cph-status') {
    connect().then(() => reply(status));
    return true;
  }
  // Asked every few seconds by the buttons, so it must not start a connection attempt itself.
  if (msg.type === 'cph-light') {
    reply(status);
    return;
  }
  if (msg.type === 'cph-activate') {
    if (status.connected) socket?.send('42["setActive"]');
    return;
  }
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.settings) connect();
});
// Wake the worker after a browser start, and again after it has been put to sleep.
chrome.runtime.onStartup?.addListener(() => connect());
chrome.alarms?.onAlarm.addListener(() => connect());
chrome.alarms?.create('cph', { periodInMinutes: 0.5 });
connect();
