#!/usr/bin/env node
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const STRICT = process.argv.includes('--strict');

function hexLuminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(fg, bg) {
  const l1 = hexLuminance(fg);
  const l2 = hexLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function listFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

function scanMatches(files, regex) {
  const hits = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (regex.test(line)) {
        hits.push(`${rel}:${idx + 1}`);
      }
      regex.lastIndex = 0;
    });
  }
  return hits;
}

// --- Gate A: Contrast (Rule 11, WCAG AA >= 4.5:1) ---
const surfaces = {
  bg: '#0b0c0f',
  sidebar: '#111318',
  card: '#13161e',
  overlay: '#151821',
};
const tokenChecks = [
  ['primary', '#e6e8ec'],
  ['secondary (zinc-400)', '#a1a1aa'],
  ['muted-target', '#8b8e98'],
  ['accent-text-target', '#7c86e8'],
];

const componentFiles = listFiles(path.join(ROOT, 'src/components'), ['.tsx', '.ts']);
const subAaClasses = scanMatches(componentFiles, /\btext-zinc-(500|600|700)\b/);
const rawAccentText = scanMatches(componentFiles, /\btext-\[#5[eE]6[aA][dD]2\]/);

console.log('=== Gate A: Readability / Contrast (Rule 11, AA >= 4.5:1) ===');
let tokenFailures = 0;
for (const [label, fg] of tokenChecks) {
  const ratios = Object.entries(surfaces).map(([name, bg]) => {
    const r = contrastRatio(fg, bg);
    if (r < 4.5) tokenFailures++;
    return `${name}:${r.toFixed(2)}`;
  });
  console.log(`  Token ${label.padEnd(22)} ${fg}  ->  ${ratios.join('  ')}`);
}
console.log(`  Sub-AA class uses (text-zinc-500/600/700): ${subAaClasses.length}`);
console.log(`  Accent-as-text (#5E6AD2, <4.5:1):          ${rawAccentText.length}`);

// --- Gate B: Visible Path (Rule 8) ---
const hoverOnlyGroup = scanMatches(
  componentFiles,
  /opacity-0[^\n"']*group-hover[^"']*:opacity-100|group-hover[^"']*:opacity-100[^\n"']*opacity-0/
);
const hoverReveal = scanMatches(componentFiles, /cadence-hover-reveal/);

console.log('\n=== Gate B: Visible Path (Rule 8, hover-only checks) ===');
console.log(`  group-hover opacity-0 reveals: ${hoverOnlyGroup.length}`);
console.log(`  cadence-hover-reveal uses:     ${hoverReveal.length}`);

// --- Gate C: Persistence Error Visibility (Rule 9 / Audit P-021) ---
const dbFiles = [path.join(ROOT, 'src/store/db.ts')];
const bareCatches = scanMatches(dbFiles, /}\s*catch\s*\{/);

console.log('\n=== Gate C: Persistence Error Handling (Rule 9 / P-021) ===');
console.log(`  Bare catch {} blocks in src/store/db.ts: ${bareCatches.length}`);

const totalIssues =
  tokenFailures +
  subAaClasses.length +
  rawAccentText.length +
  hoverOnlyGroup.length +
  hoverReveal.length +
  bareCatches.length;

console.log(
  `\nSummary: ${tokenFailures} token failure(s), ${subAaClasses.length + rawAccentText.length} contrast class hit(s), ${hoverOnlyGroup.length + hoverReveal.length} hover-only hit(s), ${bareCatches.length} bare db catch(es).`
);

if (STRICT && totalIssues > 0) {
  process.exit(1);
}
