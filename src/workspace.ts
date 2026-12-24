// Split-screen solving view: statement on the left, editor and tests on the right.
import { setLang, t } from './lang';
import { chooseLang, languageSelect } from './lang-switch';
import { createAppearance } from './appearance';
import { cphButton, sendProblem } from './cph';
import { createDrafts } from './drafts';
import { alignSamples, shortenLimits } from './samples';
import * as cf from './cf';
import { h, toast } from './dom';
import { createEditor } from './editor';
import { createHistory } from './history';
import { renderMath } from './math';
import { pretranslate, setMathRenderer, setView, translateStatement, typeset, viewLabel, type ViewMode } from './statement';
import { createTemplates, familyOf, kindLabel } from './templates';
import { addCopyButtons } from './markdown';
import { detectKind, type Kind } from './kind';
import { languageList, submitSolution, watchVerdict, type Language } from './submit';
import type { Settings } from './shared';

// Used until the submit page reports the live list (it needs a login).
const FALLBACK_LANGS: Language[] = [
  { id: '54', name: 'GNU G++17 7.3.0' },
  { id: '89', name: 'GNU G++20 13.2 (64 bit)' },
  { id: '91', name: 'GNU G++23 14.2 (64 bit)' },
  { id: '31', name: 'Python 3' },
  { id: '70', name: 'PyPy 3-64' },
  { id: '87', name: 'Java 21' },
  { id: '75', name: 'Rust 2021' },
];

async function load<T>(key: string, fallback: T): Promise<T> {
  return ((await chrome.storage.local.get(key))[key] as T | undefined) ?? fallback;
}
const store = (key: string, value: unknown) => chrome.storage.local.set({ [key]: value });

const normalize = (s: string) => s.replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n+$/, '');

export function openWorkspace(initial: cf.ProblemRef, settings: Settings) {
  if (document.getElementById('cfs-ws')) return;

  // This bundle has its own copy of the message table state.
  setLang(settings.uiLang);
  setMathRenderer(renderMath);
  let ref = initial;
  let problem: cf.Problem | null = null;
  let entries: cf.ProblemEntry[] = [];
  let languages = FALLBACK_LANGS;
  let view: ViewMode = settings.autoTranslate ? 'both' : 'original';
  let custom: cf.Sample[] = [];
  let busy = false;
  let generation = 0;
  // Where the text now in the editor belongs. It lags behind `ref` while another problem loads.
  let activeKey = '';
  // Settles once the statement of the problem on screen says what shape of program it wants.
  let kind: Kind = 'single';
  let setKind: (next: Kind) => void = () => {};
  let kindKnown = new Promise<Kind>((done) => (setKind = done));
  const originalUrl = location.href;
  const originalTitle = document.title;
  const abort = new AbortController();

  const tabs = h('nav', { class: 'cfs-tabs', 'aria-label': t('题目') });
  const statement = h('div', { class: 'problem-statement cfs-statement' });
  const statementPane = h('section', { class: 'cfs-pane cfs-left' }, statement);
  const editorHost = h('div', { class: 'cfs-editor' });
  const langSelect = h('select', { class: 'cfs-select', 'aria-label': t('语言'), onchange: () => switchLanguage() });
  const testsPanel = h('div', { class: 'cfs-panel-body' });
  const resultBar = h('div', { class: 'cfs-result', role: 'status' });
  const testsTab = h('button', { class: 'cfs-tab cfs-active', onclick: () => showPanel('tests') }, t('测试用例'));
  const historyTab = h('button', { class: 'cfs-tab', onclick: () => showPanel('history') }, t('提交记录'));
  const translateBtn = h('button', { class: 'cfs-btn', onclick: () => cycleView() }, t('翻译'));
  const runBtn = h('button', { class: 'cfs-btn', onclick: () => run(), title: 'Ctrl+Enter' }, t('▶ 运行样例'));
  const submitBtn = h('button', { class: 'cfs-btn cfs-primary', onclick: () => submit(), title: 'Ctrl+Shift+Enter' }, t('提交'));
  const splitter = h('div', { class: 'cfs-splitter', role: 'separator', 'aria-orientation': 'vertical' });

  const root = h('div', { id: 'cfs-ws', role: 'dialog', 'aria-label': t('做题模式') },
    h('header', { class: 'cfs-bar' },
      h('button', { class: 'cfs-btn cfs-ghost', onclick: () => close(), title: t('返回原页面') }, t('← 返回')),
      tabs,
      h('span', { class: 'cfs-spacer' }),
      languageSelect(async (next) => {
        flush();
        sessionStorage.setItem('cfs-reopen', cf.problemPath(ref));
        const url = new URL(cf.problemPath(ref), location.origin);
        url.searchParams.set('locale', await chooseLang(next));
        location.assign(url);
      }),
      translateBtn,
      cphButton(t('发送到 cph-ng'), () => problem && sendProblem(ref, problem)).button,
      h('a', { class: 'cfs-btn cfs-ghost', target: '_blank', rel: 'noreferrer' }, t('原页面 ↗')),
      h('button', { class: 'cfs-btn cfs-ghost', onclick: () => chrome.runtime.sendMessage({ type: 'options' }), title: t('设置') }, '⚙'),
    ),
    h('main', { class: 'cfs-main' },
      statementPane,
      splitter,
      h('section', { class: 'cfs-pane cfs-right' },
        h('div', { class: 'cfs-toolbar' }, langSelect, h('span', { class: 'cfs-spacer' }), runBtn, submitBtn),
        editorHost,
        h('div', { class: 'cfs-panel-slot' }),
      ),
    ),
  );
  const nativeLink = root.querySelector<HTMLAnchorElement>('a.cfs-ghost')!;

  const codeKey = () => `code:${ref.contestId}${ref.index}:${familyOf(currentLang().name)}`;
  const currentLang = () => languages.find((l) => l.id === langSelect.value) ?? languages[0];

  const editor = createEditor(
    editorHost,
    (code) => {
      if (activeKey) drafts.save(activeKey, code);
    },
    () => run(),
    () => submit(),
  );

  // The bottom panel: drag its top edge to resize, or fold it down to the tab row.
  const resizer = h('div', { class: 'cfs-resizer', role: 'separator', 'aria-orientation': 'horizontal', title: t('拖动调整高度，双击收起') });
  const foldBtn = h('button', { class: 'cfs-fold', onclick: () => setPanel({ collapsed: !panelState.collapsed }) });
  const panel = h('div', { class: 'cfs-panel' }, resizer,
    h('div', { class: 'cfs-panel-tabs' }, testsTab, historyTab, h('span', { class: 'cfs-spacer' }), foldBtn), resultBar, testsPanel);
  let panelState: { height: number; collapsed: boolean } = { height: 0, collapsed: false };

  function setPanel(next: Partial<typeof panelState>, save = true) {
    panelState = { ...panelState, ...next };
    const { height, collapsed } = panelState;
    panel.classList.toggle('cfs-collapsed', collapsed);
    panel.classList.toggle('cfs-sized', height > 0);
    panel.style.setProperty('--cfs-panel-h', `${height}px`);
    foldBtn.textContent = collapsed ? t('▴ 展开') : t('▾ 收起');
    foldBtn.setAttribute('aria-expanded', String(!collapsed));
    if (save) store('panel', panelState);
  }

  resizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    resizer.setPointerCapture(e.pointerId);
    const { bottom, height } = panel.getBoundingClientRect();
    const grab = e.clientY - (bottom - height);
    const move = (m: PointerEvent) => {
      // A plain click (or the two of a double-click) must not resize anything.
      if (Math.abs(m.clientY - e.clientY) < 3) return;
      const wanted = bottom - m.clientY + grab;
      // Dragged almost to the floor: fold it, and keep the old height for later.
      if (wanted < 80) setPanel({ collapsed: true }, false);
      else setPanel({ collapsed: false, height: Math.round(Math.min(wanted, panel.parentElement!.clientHeight - 140)) }, false);
    };
    resizer.addEventListener('pointermove', move);
    resizer.addEventListener('lostpointercapture', () => {
      resizer.removeEventListener('pointermove', move);
      setPanel({});
    }, { once: true });
  });
  resizer.addEventListener('dblclick', () => setPanel({ collapsed: !panelState.collapsed }));

  const templates = createTemplates(
    () => ({ family: familyOf(currentLang().name), kind, code: editor.code }),
    (code) => {
      editor.replace(code);
      editor.focus();
    },
    // The template box takes the editor's font and colours.
    () => editorHost.style.cssText,
    // Code still identical to the old template has not been worked on, so it follows the new one.
    (family, before, after) => {
      if (activeKey.endsWith(`:${family}`) && editor.code === before) editor.load(after, family);
    },
  );

  const submissions = createHistory(() => ref, async (code) => {
    editor.replace(code);
    editor.focus();
  });
  submissions.panel.hidden = true;
  let panelName: 'tests' | 'history' = 'tests';

  function showPanel(name: 'tests' | 'history') {
    panelName = name;
    if (panelState.collapsed) setPanel({ collapsed: false });
    testsTab.classList.toggle('cfs-active', name === 'tests');
    historyTab.classList.toggle('cfs-active', name === 'history');
    testsPanel.hidden = name !== 'tests';
    submissions.panel.hidden = name !== 'history';
    submissions.panel.parentElement!.classList.toggle('cfs-tall', name === 'history');
    // Re-read on every visit: a submission may have finished since.
    if (name === 'history') submissions.refresh();
  }

  const saveState = h('span', { class: 'cfs-saved', title: t('代码自动保存，刷新或下次打开都还在') }, t('自动保存'));
  const drafts = createDrafts((saved) => (saveState.textContent = saved ? t('已保存') : t('保存中…')));
  const flush = () => drafts.flush();

  async function loadCode() {
    flush();
    const key = codeKey();
    const family = familyOf(currentLang().name);
    const code = (await drafts.load(key)) ?? (await templates.get(family, await kindKnown));
    if (key !== codeKey()) return;
    activeKey = key;
    editor.load(code, family);
  }

  function fillLanguages(list: Language[], preferred: string) {
    languages = list;
    langSelect.replaceChildren(...list.map((l) => h('option', { value: l.id }, l.name)));
    langSelect.value = list.some((l) => l.id === preferred) ? preferred : list[0].id;
  }

  async function switchLanguage() {
    await store('lang', langSelect.value);
    // Also per language, for submissions coming from cph-ng.
    await store(`lang:${familyOf(currentLang().name)}`, langSelect.value);
    await loadCode();
  }

  function renderTabs() {
    const list = entries.length ? entries : [{ index: ref.index, name: '', state: '' as const }];
    tabs.replaceChildren(...list.map((e) =>
      h('button', {
        class: `cfs-tab ${e.index === ref.index ? 'cfs-active' : ''} ${e.state ? `cfs-${e.state}` : ''}`,
        title: e.name,
        onclick: () => show({ ...ref, index: e.index }),
      }, e.index),
    ));
  }

  function renderStatement(p: cf.Problem) {
    problem = p;
    kind = detectKind(p.html);
    setKind(kind);
    templates.button.textContent = `${t('模板')} · ${kindLabel(kind)}`;
    statement.innerHTML = p.html; // sanitised by toRaw()
    statement.querySelectorAll('.sample-test .input, .sample-test .output').forEach((box) => {
      const pre = box.querySelector('pre');
      if (!pre) return;
      // One element per line and nothing in between: stray line breaks in the markup
      // otherwise show up as blank lines. Existing line elements keep their group classes.
      const own = [...pre.querySelectorAll(':scope > div')];
      pre.replaceChildren(...(own.length ? own : cf.preText(pre).replace(/\n$/, '').split('\n').map((line) => h('div', {}, line))));
      box.querySelector('.title')?.append(h('button', {
        class: 'cfs-copy',
        onclick: (e: Event) => {
          const btn = e.currentTarget as HTMLElement;
          const lines = pre.querySelectorAll(':scope > div');
          navigator.clipboard.writeText(lines.length ? [...lines].map((l) => l.textContent).join('\n') : pre.innerText);
          btn.textContent = t('已复制');
          setTimeout(() => (btn.textContent = t('复制')), 1200);
        },
      }, t('复制')));
    });
    addCopyButtons(statement, () => {
      const raw = document.createElement('div');
      raw.innerHTML = p.html;
      return raw;
    }, location.origin + cf.problemPath(ref));
    setView(statement, view);
    typeset(statement);
    alignSamples(statement);
    shortenLimits(statement.parentElement!);
    if (view !== 'original') translateStatement(statement);
  }

  async function show(next: cf.ProblemRef) {
    const gen = ++generation;
    flush();
    ref = next;
    problem = null;
    setKind('single'); // Releases a load still waiting for the problem left behind.
    kindKnown = new Promise<Kind>((done) => (setKind = done));
    renderTabs();
    nativeLink.href = cf.problemPath(ref);
    history.replaceState(history.state, '', cf.problemPath(ref));
    document.title = `${ref.contestId}${ref.index} · CF Studio`;
    resultBar.textContent = '';
    resultBar.className = 'cfs-result';
    if (panelName === 'history') submissions.refresh();
    custom = await load(`tests:${ref.contestId}${ref.index}`, []);
    loadCode();
    statementPane.scrollTop = 0;
    statement.replaceChildren(h('div', { class: 'cfs-loading' }, t('加载题面…')));
    testsPanel.replaceChildren();
    try {
      const p = await cf.getProblem(ref, (fresh) => {
        if (gen !== generation) return;
        renderStatement(fresh);
        renderTests();
        toast(t('题面有更新，已刷新'));
      });
      if (gen !== generation) return;
      renderStatement(p);
      renderTests();
    } catch (e) {
      if (gen !== generation) return;
      setKind('single');
      statement.replaceChildren(h('div', { class: 'cfs-loading' }, (e as Error).message));
    }
  }

  async function cycleView() {
    const order: ViewMode[] = ['original', 'both', 'translated'];
    view = order[(order.indexOf(view) + 1) % order.length];
    setView(statement, view);
    translateBtn.textContent = viewLabel(view);
    if (view !== 'original') {
      translateBtn.classList.add('cfs-busy');
      await translateStatement(statement);
      translateBtn.classList.remove('cfs-busy');
    }
  }

  // ---- tests ----

  const allTests = () => [...(problem?.samples ?? []), ...custom];
  let results: ({ output: string; ok: boolean; stat: string } | undefined)[] = [];

  function renderTests(keepResults = false) {
    if (!keepResults) results = [];
    const sampleCount = problem?.samples.length ?? 0;
    const saveCustom = () => store(`tests:${ref.contestId}${ref.index}`, custom);
    testsPanel.replaceChildren(
      ...allTests().map((test, i) => {
        const own = i >= sampleCount;
        const res = results[i];
        const area = (field: 'input' | 'output') => h('textarea', {
          class: 'cfs-io', rows: Math.min(8, Math.max(2, test[field].replace(/\n$/, '').split('\n').length)), readonly: !own, spellcheck: 'false',
          'aria-label': field === 'input' ? t('输入') : t('期望输出'),
          oninput: (e: Event) => {
            test[field] = (e.target as HTMLTextAreaElement).value;
            saveCustom();
          },
        }, test[field]);
        return h('details', { class: `cfs-test ${res ? (res.ok ? 'cfs-ok' : 'cfs-bad') : ''}`, open: !!res && !res.ok },
          h('summary', {}, `${own ? t('自定义') : t('样例')} ${i + 1}`, res ? h('span', { class: 'cfs-stat' }, res.ok ? t('通过') : t('未通过')) : null,
            own ? h('button', { class: 'cfs-copy', onclick: () => { custom.splice(i - sampleCount, 1); saveCustom(); renderTests(); } }, t('删除')) : null),
          h('div', { class: 'cfs-io-grid' },
            h('label', {}, t('输入'), area('input')),
            h('label', {}, t('期望输出'), area('output')),
            res ? h('label', { class: 'cfs-wide' }, t('实际输出 · {0}', res.stat), h('pre', { class: 'cfs-io' }, res.output)) : null,
          ),
        );
      }),
      h('button', { class: 'cfs-btn cfs-ghost', onclick: () => { custom.push({ input: '', output: '' }); saveCustom(); renderTests(true); } }, t('+ 添加测试')),
    );
  }

  function setBusy(value: boolean) {
    busy = value;
    runBtn.disabled = submitBtn.disabled = value;
  }

  function report(text: string, kind: 'ok' | 'bad' | 'wait') {
    resultBar.className = `cfs-result cfs-${kind}`;
    resultBar.textContent = text;
  }

  async function run() {
    if (busy || !problem) return;
    showPanel('tests');
    const code = editor.code;
    const tests = allTests();
    const gen = generation;
    if (!tests.length) return toast(t('没有可运行的测试'), 'error');
    setBusy(true);
    results = [];
    try {
      for (let i = 0; i < tests.length; i++) {
        report(t('正在评测机上运行 {0}/{1}…', i + 1, tests.length), 'wait');
        const r = await cf.runOnJudge(code, langSelect.value, tests[i].input);
        if (gen !== generation) return;
        const ran = r.verdict === 'OK';
        // A custom test without an expected output passes if it ran.
        const ok = ran && (!tests[i].output.trim() || normalize(r.output) === normalize(tests[i].output));
        results[i] = { output: r.output, ok, stat: ran ? r.stat : `${r.verdict} ${r.stat}` };
        renderTests(true);
        if (!ran) break;
      }
      const passed = results.filter((r) => r?.ok).length;
      report(t('{0}/{1} 通过（按文本比对，特判题请自行判断）', passed, tests.length), passed === tests.length ? 'ok' : 'bad');
    } catch (e) {
      if (gen === generation) report((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (busy || !problem) return;
    const code = editor.code;
    const target = ref;
    const gen = generation;
    if (!code.trim()) return toast(t('代码是空的'), 'error');
    setBusy(true);
    flush();
    try {
      report(t('正在提交 {0}…', `${target.contestId}${target.index}`), 'wait');
      // Only the submit itself locks the buttons; judging can take minutes.
      const id = await submitSolution(target, langSelect.value, code).finally(() => setBusy(false));
      if (gen === generation) report(t('#{0} 已提交，等待评测…', id), 'wait');
      await watchVerdict(target, id, (v) => {
        if (gen === generation) report(`#${id} ${v.text}${v.done ? ` · ${v.time} · ${v.memory}` : ''}`, v.done ? (v.ok ? 'ok' : 'bad') : 'wait');
        if (!v.done) return;
        if (gen !== generation) toast(`${target.index}: ${v.text}`, v.ok ? 'ok' : 'error');
        const entry = entries.find((e) => e.index === target.index);
        if (entry) entry.state = v.ok || entry.state === 'ok' ? 'ok' : 'bad';
        renderTabs();
        if (panelName === 'history') submissions.refresh();
      });
    } catch (e) {
      report((e as Error).message, 'bad');
    }
  }

  // ---- layout ----

  const setSplit = (percent: number) => root.style.setProperty('--cfs-split', `${Math.min(75, Math.max(25, percent))}%`);
  splitter.addEventListener('pointerdown', (e) => {
    splitter.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => setSplit((m.clientX / window.innerWidth) * 100);
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', () => {
      splitter.removeEventListener('pointermove', move);
      store('split', parseFloat(root.style.getPropertyValue('--cfs-split')));
    }, { once: true });
  });

  function close() {
    flush();
    generation++;
    abort.abort();
    root.remove();
    document.documentElement.classList.remove('cfs-ws-open');
    document.title = originalTitle;
    // If another problem was opened here, navigate so the page underneath matches the URL.
    if (cf.problemPath(ref) !== cf.problemPath(initial)) location.assign(cf.problemPath(ref));
    else history.replaceState(history.state, '', originalUrl);
  }

  window.addEventListener('pagehide', flush, { signal: abort.signal });
  document.addEventListener('visibilitychange', () => document.hidden && flush(), { signal: abort.signal });
  // Ctrl+S is a habit: save now instead of opening the browser's "save page" dialog.
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.code !== 'KeyS') return;
    e.preventDefault();
    flush();
    toast(t('代码已保存'), 'ok');
  }, { signal: abort.signal });
  window.addEventListener('keydown', (e) => {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const i = entries.findIndex((x) => x.index === ref.index) + (e.key === 'ArrowLeft' ? -1 : 1);
    if (!entries[i]) return;
    e.preventDefault();
    show({ ...ref, index: entries[i].index });
  }, { signal: abort.signal });

  document.documentElement.classList.add('cfs-ws-open');
  const appearance = createAppearance(editorHost, settings, editor.remeasure);
  langSelect.after(appearance.button);
  appearance.button.after(templates.button, saveState);
  root.append(templates.overlay);
  editorHost.parentElement!.append(appearance.panel);
  root.querySelector('.cfs-panel-slot')!.replaceWith(panel);
  testsPanel.after(submissions.panel);
  document.body.append(root);
  translateBtn.textContent = view === 'original' ? t('翻译') : viewLabel(view);

  (async () => {
    setSplit(await load('split', 48));
    setPanel(await load('panel', panelState), false);
    fillLanguages(await load('langs', FALLBACK_LANGS), await load('lang', '89'));
    await show(ref);
    editor.focus();

    // Replace the built-in language list with the live one.
    languageList(ref).then(async (list) => {
      if (!list.length) return;
      await store('langs', list);
      const before = currentLang().name;
      // The saved choice may only exist in the live list, not in the built-in one.
      fillLanguages(list, await load('lang', langSelect.value));
      if (familyOf(currentLang().name) !== familyOf(before)) await loadCode();
    }).catch(() => {});

    try {
      entries = await cf.contestProblems(ref);
      renderTabs();
      if (settings.preload) {
        const here = entries.findIndex((e) => e.index === ref.index);
        // Next problems first, since they are the likely next click.
        const order = [...entries.slice(here + 1), ...entries.slice(0, here + 1)];
        await cf.preload(order.map((e) => ({ ...ref, index: e.index })), (_, p) => {
          if (abort.signal.aborted || !settings.pretranslate) return;
          const raw = document.createElement('div');
          raw.innerHTML = p.html;
          pretranslate(raw);
        });
      }
    } catch {
      /* the tab strip just shows the current problem */
    }
  })();

}
