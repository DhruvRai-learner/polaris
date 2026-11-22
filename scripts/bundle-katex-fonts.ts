import fs from 'fs';
import path from 'path';

/**
 * Automate local KaTeX font bundling.
 * Copies .woff2 font files from node_modules/katex/dist/fonts/ into public/fonts/katex/
 * so that strict CSP font-src 'self' never blocks math rendering.
 */
const srcDir = path.resolve(process.cwd(), 'node_modules/katex/dist/fonts');
const destDir = path.resolve(process.cwd(), 'public/fonts/katex');

if (!fs.existsSync(srcDir)) {
  console.error(`Source directory not found: ${srcDir}`);
  process.exit(1);
}

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

const files = fs.readdirSync(srcDir);
const woff2Files = files.filter((f) => f.endsWith('.woff2'));

console.log(`Copying ${woff2Files.length} KaTeX .woff2 font files to ${destDir}...`);

let copiedCount = 0;
for (const file of woff2Files) {
  const srcFile = path.join(srcDir, file);
  const destFile = path.join(destDir, file);
  fs.copyFileSync(srcFile, destFile);
  copiedCount++;
}

console.log(`Successfully bundled ${copiedCount} KaTeX font files locally.`);
