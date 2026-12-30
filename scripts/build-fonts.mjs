#!/usr/bin/env node
/**
 * 生成站点使用的中文字体子集，并复制拉丁字体到 src/assets/fonts。
 * 修改 src/、index.html 或 README.md 的文案后重新执行 `pnpm fonts`。
 */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = join(root, "src/assets/fonts");
mkdirSync(outDir, { recursive: true });

const extensions = new Set([".tsx", ".ts", ".html", ".css", ".md", ".json"]);
const chars = new Set();

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path);
    else if (extensions.has(entry.slice(entry.lastIndexOf(".")))) {
      for (const char of readFileSync(path, "utf8")) chars.add(char);
    }
  }
}

walk(join(root, "src"));
for (const char of readFileSync(join(root, "index.html"), "utf8")) chars.add(char);
if (existsSync(join(root, "README.md"))) {
  for (const char of readFileSync(join(root, "README.md"), "utf8")) chars.add(char);
}

for (let code = 0x20; code <= 0x7e; code += 1) chars.add(String.fromCodePoint(code));
for (const char of "·—–…“”‘’「」『』《》〈〉【】、，。；：！？（）≥≤×÷±°•§¶†‡№") chars.add(char);

const text = [...chars].join("");
const charsetFile = "/tmp/dspy-charset.txt";
writeFileSync(charsetFile, text);

const faces = [
  { family: "sans", weight: 400, file: "NotoSansCJK-Regular.ttc" },
  { family: "sans", weight: 500, file: "NotoSansCJK-Medium.ttc" },
  { family: "sans", weight: 700, file: "NotoSansCJK-Bold.ttc" },
  { family: "serif", weight: 600, file: "NotoSerifCJK-SemiBold.ttc" },
  { family: "serif", weight: 900, file: "NotoSerifCJK-Black.ttc" },
];

for (const face of faces) {
  const source = `/usr/share/fonts/opentype/noto/${face.file}`;
  const target = join(outDir, `dspy-${face.family}-sc-${face.weight}.woff2`);
  execFileSync("pyftsubset", [
    source,
    "--font-number=2",
    `--text-file=${charsetFile}`,
    "--flavor=woff2",
    "--layout-features=*",
    "--no-hinting",
    "--desubroutinize",
    `--output-file=${target}`,
  ]);
  console.log(
    `dspy-${face.family}-sc-${face.weight}.woff2`,
    `${Math.round(statSync(target).size / 1024)} KB`,
  );
}

const latinCopies = [
  [
    "node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2",
    "newsreader-latin-normal.woff2",
  ],
  [
    "node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2",
    "newsreader-latin-italic.woff2",
  ],
  [
    "node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2",
    "instrument-sans-latin-normal.woff2",
  ],
  [
    "node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
    "jetbrains-mono-latin-normal.woff2",
  ],
];

for (const [from, to] of latinCopies) {
  const source = join(root, from);
  if (!existsSync(source)) {
    console.warn(`missing font: ${from}`);
    continue;
  }
  copyFileSync(source, join(outDir, to));
  console.log(to, `${Math.round(statSync(join(outDir, to)).size / 1024)} KB`);
}

console.log(`charset: ${chars.size} characters`);
