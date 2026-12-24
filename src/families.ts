// Which language a Codeforces compiler name or a piece of source code belongs to.
const CPP = '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    return 0;\n}\n';

/** [id, label, pattern matched against Codeforces' language name, built-in template]. Order matters. */
export const FAMILIES: [string, string, RegExp, string][] = [
  ['cpp', 'C++', /c\+\+|g\+\+|clang/i, CPP],
  ['c', 'C', /\bgcc\b|\bg11\b|\bc1[0-9]\b/i, '#include <stdio.h>\n\nint main(void) {\n\n    return 0;\n}\n'],
  ['csharp', 'C#', /c#/i, 'using System;\n\nclass Program {\n    static void Main() {\n    }\n}\n'],
  ['python', 'Python', /python|pypy/i, 'import sys\n\ndef main():\n    data = sys.stdin.read().split()\n\nmain()\n'],
  ['javascript', 'JavaScript', /javascript|node/i, ''],
  ['java', 'Java', /java/i, 'import java.util.*;\nimport java.io.*;\n\npublic class Main {\n    public static void main(String[] args) throws IOException {\n    }\n}\n'],
  ['kotlin', 'Kotlin', /kotlin/i, 'fun main() {\n}\n'],
  ['go', 'Go', /\bgo\b/i, 'package main\n\nimport (\n    "bufio"\n    . "fmt"\n    "os"\n)\n\nfunc main() {\n    in := bufio.NewReader(os.Stdin)\n    out := bufio.NewWriter(os.Stdout)\n    defer out.Flush()\n\n    var n int\n    Fscan(in, &n)\n    Fprintln(out, n)\n}\n'],
  ['rust', 'Rust', /rust/i, 'use std::io::*;\n\nfn main() {\n    let mut s = String::new();\n    stdin().read_to_string(&mut s).unwrap();\n}\n'],
  ['pascal', 'Pascal', /pascal|delphi|fpc/i, ''],
  ['haskell', 'Haskell', /haskell|ghc/i, ''],
  ['ruby', 'Ruby', /ruby/i, ''],
  ['php', 'PHP', /php/i, ''],
  ['scala', 'Scala', /scala/i, ''],
  ['ocaml', 'OCaml', /ocaml/i, ''],
  ['perl', 'Perl', /perl/i, ''],
  ['d', 'D', /^d\b|dmd/i, ''],
  ['text', '其他语言', /./, ''],
];

export const familyOf = (name: string) => FAMILIES.find((f) => f[2].test(name))![0];

/**
 * cph-ng sends only the source, not the file name, so the language is read from the code.
 * null when unsure: better to let the user pick than to submit with the wrong compiler.
 */
export function guessFamily(source: string): string | null {
  const has = (re: RegExp) => re.test(source);
  if (has(/^\s*#\s*include\s*[<"]/m)) {
    const cpp = has(/\bstd::|\busing\s+namespace\b|\btemplate\s*<|\bclass\s+\w|\bauto\s+\w|#\s*include\s*<[^>.]+>|<bits\/stdc\+\+\.h>/);
    return cpp ? 'cpp' : 'c';
  }
  if (has(/^\s*package\s+main\b/m)) return 'go';
  if (has(/^\s*using\s+System\b/m) || has(/\bstatic\s+(async\s+)?(void|int|Task)\s+Main\s*\(/)) return 'csharp';
  if (has(/\bstatic\s+(final\s+)?void\s+main\s*\(/) || has(/^\s*import\s+java\./m)) return 'java';
  if (has(/\bfn\s+main\s*\(/)) return 'rust';
  if (has(/\bfun\s+main\s*\(/)) return 'kotlin';
  if (has(/\brequire\s*\(\s*['"]|\bprocess\.std(in|out)\b|\bconsole\.log\s*\(/)) return 'javascript';
  if (has(/^\s*(def\s+\w+\s*\(.*:\s*$|from\s+[\w.]+\s+import\s|import\s+(sys|math|collections|heapq|bisect|itertools)\b)/m) || has(/\b(input\s*\(\s*\)|sys\.stdin)/) || has(/^print\s*\(.*\)\s*$/m)) {
    return 'python';
  }
  return null;
}
