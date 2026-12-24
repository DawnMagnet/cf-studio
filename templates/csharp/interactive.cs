using System;

class Program {
    static int Ask(int x) {
        Console.WriteLine("? " + x);
        Console.Out.Flush();
        int reply = int.Parse(Console.ReadLine());
        if (reply == -1) Environment.Exit(0);
        return reply;
    }

    static void Solve() {
    }

    static void Main() {
        for (int t = int.Parse(Console.ReadLine()); t > 0; t--) Solve();
    }
}
