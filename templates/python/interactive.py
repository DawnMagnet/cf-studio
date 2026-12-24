import sys

input = sys.stdin.readline

def ask(x):
    print("?", x, flush=True)
    reply = int(input())
    if reply == -1:
        sys.exit()
    return reply

def solve():
    pass

for _ in range(int(input())):
    solve()
