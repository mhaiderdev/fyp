import fs from 'fs';

const p = new URL('../client/src/pages/FeesPages.tsx', import.meta.url);
let s = fs.readFileSync(p, 'utf8');

// Remove BoardingGoPage helper if still present
s = s.replace(
  /\/\*\* Phone-camera entry:[\s\S]*?^export function BoardingGoPage\(\) \{[\s\S]*?^\}\r?\n\r?\n/m,
  '',
);

const start = s.indexOf('export function BoardingPage()');
const end = s.indexOf('export function DriverScanPage()');
if (start < 0 || end < 0) {
  console.error('markers', start, end);
  process.exit(1);
}

s =
  s.slice(0, start) +
  "export { BoardingPage, BoardingGoPage } from './BoardingPage';\n\n" +
  s.slice(end);

fs.writeFileSync(p, s);
console.log('stripped ok, bytes', s.length);
