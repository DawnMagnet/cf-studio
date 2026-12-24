const rl = require('readline').createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();
const read = async () => Number((await lines.next()).value);

async function ask(x) {
  console.log(`? ${x}`);
  const reply = await read();
  if (reply === -1) process.exit(0);
  return reply;
}

async function solve() {

}

(async () => {
  for (let t = await read(); t > 0; t--) await solve();
  rl.close();
})();
