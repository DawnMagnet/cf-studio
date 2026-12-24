// Hover a sample line to light up its test case (in the input and the output), click to keep it lit.
const LINE = '.sample-test pre > div';

/** The line under the pointer, with every line of the same test case. */
function group(target: EventTarget | null): Element[] {
  const line = target instanceof Element ? target.closest(LINE) : null;
  if (!line) return [];
  // Multi-test samples are marked test-example-line-N by Codeforces; other lines stand alone.
  const mark = [...line.classList].find((c) => /^test-example-line-\d+$/.test(c));
  return mark ? [...line.closest('.sample-test')!.querySelectorAll(`pre > div.${mark}`)] : [line];
}

export function installSampleHighlight() {
  let hovered: Element[] = [];
  const hover = (next: Element[]) => {
    hovered.forEach((l) => l.classList.remove('cfs-hover'));
    hovered = next;
    hovered.forEach((l) => l.classList.add('cfs-hover'));
  };
  document.addEventListener('mouseover', (e) => hover(group(e.target)));
  document.addEventListener('click', (e) => {
    // Dragging to select text for copying is not a click on the line.
    if (!window.getSelection()?.isCollapsed) return;
    const lines = group(e.target);
    if (!lines.length) return;
    const on = !(e.target as Element).closest(LINE)!.classList.contains('cfs-picked');
    lines.forEach((l) => l.classList.toggle('cfs-picked', on));
  });
}

/** Lines of one column, keyed by test case number, in page order. */
function cases(column: Element): Map<string, HTMLElement[]> {
  const found = new Map<string, HTMLElement[]>();
  column.querySelectorAll<HTMLElement>('pre > div').forEach((line) => {
    const mark = [...line.classList].find((c) => /^test-example-line-\d+$/.test(c));
    if (mark) found.set(mark, [...(found.get(mark) ?? []), line]);
  });
  return found;
}

/** Pads the shorter side so each answer starts level with the first line of its test case. */
function align(box: Element) {
  box.querySelectorAll<HTMLElement>('pre > div').forEach((line) => {
    line.style.removeProperty('margin-top');
    line.style.removeProperty('padding-bottom');
    line.classList.remove('cfs-first-case');
  });
  const columns = [...box.children].filter((c) => c.matches('.input, .output'));
  for (let i = 0; i + 1 < columns.length; i += 2) {
    const [input, output] = [columns[i], columns[i + 1]];
    // Stacked (narrow pane): there is nothing to line up.
    if (output.getBoundingClientRect().left < input.getBoundingClientRect().right) continue;
    const left = cases(input);
    // Top to bottom, so that each measurement includes the padding added above it.
    for (const [mark, [answer]] of cases(output)) {
      const question = left.get(mark)?.[0];
      if (!question) continue;
      const gap = question.getBoundingClientRect().top - answer.getBoundingClientRect().top;
      if (Math.abs(gap) < 0.5) continue;
      const lower = gap > 0 ? answer : question;
      // Extra height goes to the end of the case above, so its highlight stays one block.
      const above = lower.previousElementSibling as HTMLElement | null;
      if (above) above.style.paddingBottom = `${(parseFloat(above.style.paddingBottom) || 0) + Math.abs(gap)}px`;
      else {
        // Nothing above to carry the divider the other column has here.
        lower.style.marginTop = `${Math.abs(gap)}px`;
        lower.classList.add('cfs-first-case');
      }
    }
  }
}

// Only a width change (first layout, dragging the splitter) calls for a new pass;
// the padding added here changes the height, which must not start another one.
const widths = new WeakMap<Element, number>();
const observer = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries) {
    if (widths.get(target) === contentRect.width) continue;
    widths.set(target, contentRect.width);
    requestAnimationFrame(() => align(target));
  }
});

export function alignSamples(root: ParentNode) {
  root.querySelectorAll('.sample-test').forEach((box) => observer.observe(box));
}

/** "2 seconds" -> "2s", "256 megabytes" -> "256MB" (also the Russian wording). */
export function shortenLimits(root: ParentNode) {
  root.querySelectorAll('.problem-statement .header :is(.time-limit, .memory-limit), .cfs-statement .header :is(.time-limit, .memory-limit)').forEach((box) => {
    box.childNodes.forEach((node) => {
      if (node.nodeType !== Node.TEXT_NODE) return;
      node.textContent = node.textContent!.trim()
        .replace(/\s*(seconds?|секунд\S*)/i, 's')
        .replace(/\s*(megabytes?|мегабайт\S*)/i, 'MB');
    });
  });
}
