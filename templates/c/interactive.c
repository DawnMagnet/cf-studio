#include <stdio.h>
#include <stdlib.h>

static int ask(int x) {
    printf("? %d\n", x);
    fflush(stdout);
    int reply;
    if (scanf("%d", &reply) != 1 || reply == -1) exit(0);
    return reply;
}

static void solve(void) {

}

int main(void) {
    int t;
    if (scanf("%d", &t) != 1) return 0;
    while (t--) solve();
    return 0;
}
