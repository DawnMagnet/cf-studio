import java.util.*;
import java.io.*;

public class Main {
    static BufferedReader in = new BufferedReader(new InputStreamReader(System.in));

    static int ask(int x) throws IOException {
        System.out.println("? " + x);
        System.out.flush();
        int reply = Integer.parseInt(in.readLine().trim());
        if (reply == -1) System.exit(0);
        return reply;
    }

    static void solve() throws IOException {
    }

    public static void main(String[] args) throws IOException {
        for (int t = Integer.parseInt(in.readLine().trim()); t > 0; t--) solve();
    }
}
