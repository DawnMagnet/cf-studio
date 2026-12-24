#[cfg_attr(any(), rustfmt::skip)]
#[allow(unused)]
pub mod io {
    #[macro_export] macro_rules! input{
        (mut $v:ident:$t:tt,$($r:tt)*)=>{let mut $v=__input_inner!($t);input!($($r)*)};
        ($v:ident:$t:tt,$($r:tt)*)=>{let $v=__input_inner!($t);input!($($r)*)};
        (mut $v:ident:$t:tt)=>{let mut $v=__input_inner!($t);};
        ($v:ident:$t:tt)=>{let $v=__input_inner!($t);};
        ()=>{};}
    #[macro_export(local_inner_macros)] macro_rules! __input_inner{
        (($($t:tt),*))=>{($(__input_inner!($t)),*)};
        ([$t:tt;$n:expr])=>{(0..$n).map(|_|__input_inner!($t)).collect::<Vec<_>>()};
        ([$t:tt])=>{{let n=__input_inner!(usize);(0..n).map(|_|__input_inner!($t)).collect::<Vec<_>>()}};
        (chars)=>{__input_inner!(String).chars().collect::<Vec<_>>()};
        (bytes)=>{__input_inner!(String).into_bytes()};
        (usize1)=>{__input_inner!(usize)-1};
        ($t:ty)=>{$crate::io::read::<$t>()};}
    #[macro_export] macro_rules! println{($($a:tt)*)=>
        {$crate::io::write(|w|{use std::io::Write;std::writeln!(w,$($a)*).unwrap()})};}
    #[macro_export] macro_rules! print{($($a:tt)*)=>
        {$crate::io::write(|w|{use std::io::Write;std::write!(w,$($a)*).unwrap()})};}
    #[macro_export] macro_rules! flush{()=>
        {$crate::io::write(|w|{use std::io::Write;w.flush().unwrap()})};}
    #[macro_export] macro_rules! dbg{($($a:expr),*)=>{eprintln!(concat!("{}:{}:{}: ",$(stringify!($a)," = {:?}, "),*),file!().split('/').last().unwrap(),line!(),column!(),$($a),*);}}
    use std::{io::{self,BufRead,Write,StdinLock,StdoutLock,BufWriter},cell::RefCell,str::from_utf8};
    thread_local!{pub static I:RefCell<StdinLock<'static>>=RefCell::new(io::stdin().lock());
        pub static O:RefCell<BufWriter<StdoutLock<'static>>>=RefCell::new(BufWriter::new(io::stdout().lock()));}
    pub fn read<T:std::str::FromStr>() -> T where T::Err:std::fmt::Debug {
        I.with(|r|{let mut r=r.borrow_mut();let mut s=vec![];loop{
            let b=r.fill_buf().unwrap();if b.is_empty(){break}
            if let Some(i)=b.iter().position(|&c|c.is_ascii_whitespace()){s.extend(&b[..i]);r.consume(i+1);if !s.is_empty(){break}}
            else{s.extend(b);let n=b.len();r.consume(n)}}from_utf8(&s).unwrap().parse().unwrap()})
    }
    pub fn write<F:FnOnce(&mut BufWriter<StdoutLock>)>(f:F){O.with(|w|f(&mut w.borrow_mut()))}
}

fn ask(x: usize) -> i64 {
    println!("? {}", x);
    flush!();
    input! { reply: i64 }
    if reply == -1 {
        std::process::exit(0);
    }
    reply
}

fn main() {
    input! { t: usize }
    for _ in 0..t {
        solve();
    }
    flush!();
}

fn solve() {
    input! {
        n: usize,
    }
}
