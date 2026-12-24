import sys

input = lambda: sys.stdin.readline().strip()
II = lambda: int(input())
MI = lambda: input().split()
LI = lambda: list(MI())
MII = lambda: map(int, MI())
LII = lambda: list(map(int, MI()))
GMI = lambda: (int(x) - 1 for x in MI())
LGMI = lambda: [int(x) - 1 for x in MI()]

def ask(x):
    print("?", x, flush=True)
    reply = II()
    if reply == -1:
        sys.exit()
    return reply

def solve():
    n = II()

def main():
    for _ in range(II()):
        solve()

if __name__ == '__main__':
    main()
