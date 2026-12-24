// What shape of program a problem asks for.
export type Kind = 'single' | 'multi' | 'interactive';

export interface Clues {
  /** Text of the statement before the input section. */
  legend: string;
  /** Text of the input section. */
  input: string;
  /** Section headings. */
  headings: string[];
  /** Codeforces marks the lines of a sample that holds several test cases. */
  groupedSample: boolean;
}

const INTERACTIVE_HEADING = /^(interaction|interaction protocol|протокол взаимодействия|взаимодействие)/i;
const INTERACTIVE_TEXT = /this is an interactive (problem|task)|это интерактивная задача/i;
const MULTI_TEXT = /number of (the )?(test ?cases|testcases|input data sets|test sets)|each test (contains|consists of) (multiple|several)|multiple test cases|количество (наборов|тестовых)|несколько наборов|количество тестов/i;

export function kindOf({ legend, input, headings, groupedSample }: Clues): Kind {
  if (headings.some((h) => INTERACTIVE_HEADING.test(h.trim())) || INTERACTIVE_TEXT.test(`${legend} ${input}`)) return 'interactive';
  return groupedSample || MULTI_TEXT.test(input) ? 'multi' : 'single';
}

export function detectKind(statementHtml: string): Kind {
  const doc = new DOMParser().parseFromString(statementHtml, 'text/html');
  const input = doc.querySelector('.input-specification')?.textContent ?? '';
  return kindOf({
    legend: doc.querySelector('.header + div')?.textContent ?? '',
    input,
    headings: [...doc.querySelectorAll('.section-title')].map((e) => e.textContent ?? ''),
    groupedSample: !!doc.querySelector('.sample-test [class*="test-example-line-"]'),
  });
}
