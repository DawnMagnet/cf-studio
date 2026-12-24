import java.util.*;
import java.io.*;

public class Main {
    static StreamTokenizer in = new StreamTokenizer(new BufferedInputStream(System.in));

    static int nextInt() throws IOException {
        in.nextToken();
        return (int) in.nval;
    }

    static void solve(PrintWriter out) throws IOException {
    }

    public static void main(String[] args) throws IOException {
        PrintWriter out = new PrintWriter(System.out);
        for (int t = nextInt(); t > 0; t--) solve(out);
        out.flush();
    }
}
