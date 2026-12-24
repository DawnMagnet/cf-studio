#include <bits/stdc++.h>
using namespace std;

// Keep cin tied and end every query with endl, so it is flushed.
int ask(int x) {
    cout << "? " << x << endl;
    int reply;
    if (!(cin >> reply) || reply == -1) exit(0);
    return reply;
}

void solve() {

}

int main() {
    int t;
    cin >> t;
    while (t--) solve();
}
