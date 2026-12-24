#include <bits/extc++.h>
#define REP(i, j) for (int i = 0; i < (j); ++i)
#if !defined(ONLINE_JUDGE) && __has_include(<icecream.hpp>)
#include <icecream.hpp>
#else
#define IC(...)
#endif
using namespace std;
using ll = int64_t;
auto __fastio__ = []() {
  return cin.tie(nullptr)->sync_with_stdio(false);
}();
static void solve();

// cin stays untied, so every query ends with endl to flush it.
static int ask(int x) {
  cout << "? " << x << endl;
  int reply;
  if (!(cin >> reply) || reply == -1) exit(0);
  return reply;
}

int main() {
  int T = 1;
  cin >> T;
  REP (i, T) { solve(); }
}

void solve() {

}
