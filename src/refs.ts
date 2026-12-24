// Problem addresses. Free of DOM and storage, so the background worker can use it too.
export interface ProblemRef {
  /** Contest root such as "/contest/4", "/gym/102688", "/group/x/contest/1" or "/problemset". */
  base: string;
  contestId: string;
  index: string;
}

export function parseProblemUrl(path: string): ProblemRef | null {
  let m = path.match(/^\/problemset\/problem\/(\d+)\/([^/?#]+)/);
  if (m) return { base: '/problemset', contestId: m[1], index: m[2] };
  m = path.match(/^((?:\/group\/[^/]+)?\/(?:contest|gym)\/(\d+))\/problem\/([^/?#]+)/);
  return m ? { base: m[1], contestId: m[2], index: m[3] } : null;
}

export function problemPath(r: ProblemRef): string {
  return r.base === '/problemset' ? `/problemset/problem/${r.contestId}/${r.index}` : `${r.base}/problem/${r.index}`;
}
