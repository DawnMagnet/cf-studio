use std::io::*;

fn read() -> i64 {
    let mut line = String::new();
    stdin().read_line(&mut line).unwrap();
    line.trim().parse().unwrap()
}

fn ask(x: i64) -> i64 {
    println!("? {}", x);
    stdout().flush().unwrap();
    let reply = read();
    if reply == -1 {
        std::process::exit(0);
    }
    reply
}

fn solve() {

}

fn main() {
    for _ in 0..read() {
        solve();
    }
}
