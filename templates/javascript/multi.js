const lines = require('fs').readFileSync(0, 'utf8').split('\n');
let at = 0;
const next = () => lines[at++].trim();

function solve() {

}

for (let t = Number(next()); t > 0; t--) solve();
