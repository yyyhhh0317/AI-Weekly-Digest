#!/usr/bin/env node
/**
 * tools/build.mjs
 * 把 data/*.md（带 Front Matter）编译成两份产物：
 *   data/index.json   摘要清单：期次元数据，供 CI 检测与外部脚本使用
 *   data/issues.json  页面数据：完整正文与链接，由 index.html 在运行时读取
 *
 * 用法：
 *   node tools/build.mjs           生成 / 覆盖两份产物
 *   node tools/build.mjs --check   只检测：Front Matter 是否合法、清单与正文是否一致、
 *                                  已提交的产物是否与 Markdown 同步（不同步则退出码 1）
 *
 * 零依赖，只用 Node 内置模块。Markdown 是唯一内容源，产物不要手改。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const OUT_MANIFEST = path.join(DATA_DIR, "index.json");
const OUT_ISSUES = path.join(DATA_DIR, "issues.json");
const CHECK = process.argv.includes("--check");

/** 类别表：键 → 显示名。键同时对应 index.html 里 .tag[data-c="键"] 的颜色。 */
const CATEGORIES = {
  risk: "能力与风险",
  cost: "模型与成本",
  prod: "产品形态",
  pol: "监管"
};

const problems = [];
const fail = (msg) => problems.push({ level: "error", msg });
const warn = (msg) => problems.push({ level: "warn", msg });

/* ---------------- 小工具 ---------------- */

const stripBold = (s) => String(s || "").replace(/\*\*/g, "");

/** Markdown 行内强调 → 页面用的行内标签 */
function inline(text, tag) {
  return String(text || "")
    .trim()
    .replace(/\*\*([^*]+)\*\*/g, (_, m) => `<${tag}>${m}</${tag}>`);
}

/** 链接没有显式标签时，从链接文字里推一个短标签 */
function shorten(text) {
  let t = String(text || "").replace(/\s+—\s+.*$/, "").trim();
  if (t.length > 26) t = t.slice(0, 24).trim() + "…";
  return t;
}

const LINK_RE = /(?:（([^）]+)）\s*[：:]?\s*)?\[([^\]]+)\]\(([^)\s]+)\)/g;

function parseLinks(text) {
  const out = [];
  let m;
  LINK_RE.lastIndex = 0;
  while ((m = LINK_RE.exec(text))) {
    out.push({ label: m[1] ? m[1].trim() : shorten(m[2]), href: m[3].trim() });
  }
  return out;
}

function catKey(label) {
  const t = stripBold(label).trim();
  if (CATEGORIES[t]) return t;
  for (const [k, v] of Object.entries(CATEGORIES)) if (v === t) return k;
  return null;
}

const pad2 = (n) => String(n).padStart(2, "0");
const mdShort = (d) => d.slice(5).replace("-", ".");

function isoWeek(dateStr) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3);
  const y = d.getUTCFullYear();
  const f = new Date(Date.UTC(y, 0, 4));
  f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7) + 3);
  return { year: y, week: 1 + Math.round((d - f) / 604800000) };
}

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !isNaN(Date.parse(s));

/* ---------------- Front Matter ---------------- */

function unquote(v) {
  const s = v.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    const q = s[0];
    const inner = s.slice(1, -1);
    return q === '"' ? inner.replace(/\\"/g, '"').replace(/\\n/g, "\n") : inner.replace(/''/g, "'");
  }
  return s.replace(/\s+#.*$/, "").trim();
}

/** 只支持这个项目用到的 YAML 子集：`key: value`、`key: [a, b]`、行尾注释 */
function parseFrontMatter(raw, file) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/);
  if (!m) {
    fail(`${file}：缺少 Front Matter（文件开头需要 --- 包裹的元数据块）`);
    return { data: {}, body: raw, hasFM: false };
  }
  const data = {};
  for (const line of m[1].replace(/\r/g, "").split("\n")) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const i = line.indexOf(":");
    if (i < 0) {
      warn(`${file}：Front Matter 无法解析的行「${line.trim()}」`);
      continue;
    }
    const key = line.slice(0, i).trim();
    const rawVal = line.slice(i + 1).trim();
    if (/^\[.*\]$/.test(rawVal)) {
      data[key] = rawVal.slice(1, -1).split(",").map((s) => unquote(s)).filter(Boolean);
    } else {
      data[key] = unquote(rawVal);
    }
  }
  return { data, body: raw.slice(m[0].length), hasFM: true };
}

/* ---------------- Markdown 正文 ---------------- */

function splitSections(lines) {
  const sections = [];
  let cur = null;
  for (const line of lines) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) {
      cur = { heading: h[1].trim(), body: [] };
      sections.push(cur);
      continue;
    }
    if (cur) cur.body.push(line);
  }
  return sections;
}

/** 取「**标签**：」开头的段落（支持跨行，遇到空行 / 下一个 ** 标签 / 列表项即停） */
function paragraph(body, label) {
  const re = new RegExp("^\\*\\*" + label + "\\*\\*[：:]\\s*");
  const i = body.findIndex((l) => re.test(l.trim()));
  if (i < 0) return "";
  const parts = [body[i].trim().replace(re, "").trim()];
  for (let j = i + 1; j < body.length; j++) {
    const l = body[j].trim();
    if (!l || /^\*\*/.test(l) || /^-\s/.test(l) || /^---/.test(l) || /^##/.test(l)) break;
    parts.push(l);
  }
  return parts.join(" ");
}

function parseItem(heading, body, file) {
  const title = heading.replace(/^\d+[.、]\s*/, "").trim();
  const what = paragraph(body, "发生了什么");
  const why = paragraph(body, "为什么值得关注");
  if (!what) warn(`${file}：条目「${title}」缺少「**发生了什么**：」`);
  if (!why) warn(`${file}：条目「${title}」缺少「**为什么值得关注**：」`);

  const whyIdx = body.findIndex((l) => /^\*\*为什么值得关注\*\*/.test(l.trim()));
  const meta = body.slice(whyIdx >= 0 ? whyIdx + 1 : 0);

  const catLine = meta.find((l) => /^\s*-\s*类别[：:]/.test(l));
  const key = catLine ? catKey(catLine.replace(/^\s*-\s*类别[：:]\s*/, "")) : null;
  if (!key) fail(`${file}：条目「${title}」缺少或写错了「- 类别：」（可选：${Object.values(CATEGORIES).join(" / ")}）`);

  const dateLine = meta.find((l) => /发布日期[：:]/.test(l));
  const dateMatch = dateLine && dateLine.match(/(\d{4}-\d{2}-\d{2})/);
  if (!dateMatch) fail(`${file}：条目「${title}」缺少「- 发布日期：YYYY-MM-DD」`);

  const linkStart = meta.findIndex((l) => /原始链接/.test(l));
  const links = parseLinks((linkStart >= 0 ? meta.slice(linkStart) : meta).join("\n"));
  if (!links.length) fail(`${file}：条目「${title}」没有任何一手链接`);

  return {
    cat: key || Object.keys(CATEGORIES)[0],
    date: dateMatch ? dateMatch[1] : "",
    src: [...new Set(links.map((l) => {
      try { return new URL(l.href).hostname.replace(/^www\./, ""); } catch { return ""; }
    }).filter(Boolean))].join(" / "),
    title,
    what: inline(what, "b"),
    why: inline(why, "b"),
    links
  };
}

function parseExtras(body) {
  const out = [];
  for (const line of body) {
    if (!/^-\s+/.test(line)) continue;
    const bold = line.match(/^-\s+\*\*(.+?)\*\*/);
    const title = bold ? bold[1].trim() : line.replace(/^-\s+/, "").split("：")[0].trim();
    const links = parseLinks(line);
    const desc = line
      .replace(/^-\s+\*\*(.+?)\*\*[：:]?/, "")
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "")
      .replace(/\s+/g, " ")
      .trim();
    out.push({ title, desc, links });
  }
  return out;
}

function parseIssue(file) {
  const raw = fs.readFileSync(path.join(DATA_DIR, file), "utf8").replace(/\r\n/g, "\n");
  const { data: fm, body } = parseFrontMatter(raw, file);
  const lines = body.split("\n");

  const h1 = (lines.find((l) => /^#\s/.test(l)) || "").replace(/^#\s*/, "").trim();

  // 周期：优先 Front Matter，其次回退到 H1 里的日期区间
  let start = fm.start;
  let end = fm.end;
  if (!isDate(start) || !isDate(end)) {
    const m = h1.match(/(\d{4})-(\d{2})-(\d{2})\s*[—–-]+\s*(?:(\d{4})-)?(\d{2})-(\d{2})/);
    if (!m) {
      fail(`${file}：Front Matter 缺少合法的 start / end（YYYY-MM-DD），H1 里也找不到日期区间`);
      start = end = "1970-01-01";
    } else {
      start = isDate(start) ? start : `${m[1]}-${m[2]}-${m[3]}`;
      end = isDate(end) ? end : `${m[4] || m[1]}-${m[5]}-${m[6]}`;
      warn(`${file}：Front Matter 未提供 start / end，已回退到 H1 里的日期区间`);
    }
  }
  if (isDate(start) && isDate(end) && start > end) fail(`${file}：start（${start}）晚于 end（${end}）`);

  const iso = isoWeek(end);
  const week = `${iso.year}-W${pad2(iso.week)}`;
  if (fm.week && fm.week !== week) warn(`${file}：Front Matter 的 week（${fm.week}）与 end 推算出的 ${week} 不一致，以 ${week} 为准`);

  const sections = splitSections(lines);
  const items = [];
  const extras = [];
  let conclusion = "";

  for (const sec of sections) {
    if (/筛选标准/.test(sec.heading)) continue;
    if (/顺带一提/.test(sec.heading)) { extras.push(...parseExtras(sec.body)); continue; }
    if (/结论/.test(sec.heading)) {
      const text = sec.body.filter((l) => !/^\s*-{3,}\s*$/.test(l)).join(" ").replace(/\s+/g, " ").trim();
      conclusion = inline(text, "b");
      continue;
    }
    if (/^\d+[.、]\s*/.test(sec.heading)) { items.push(parseItem(sec.heading, sec.body, file)); continue; }
    warn(`${file}：跳过了未识别的小节「${sec.heading}」`);
  }

  if (!items.length) fail(`${file}：没有解析到任何条目（小节标题需形如「## 1. 标题」）`);

  // Front Matter 与正文对账
  if (fm.items != null && Number(fm.items) !== items.length) {
    fail(`${file}：Front Matter 写的 items: ${fm.items}，正文实际 ${items.length} 条`);
  }
  const derivedCats = [...new Set(items.map((i) => i.cat))];
  if (Array.isArray(fm.categories)) {
    const declared = fm.categories.map((c) => catKey(c) || c);
    const missing = derivedCats.filter((c) => !declared.includes(c));
    if (missing.length) warn(`${file}：Front Matter 的 categories 少了正文里出现的 ${missing.join(" / ")}`);
  }

  for (const it of items) {
    if (it.date && isDate(start) && isDate(end) && (it.date < start || it.date > end)) {
      warn(`${file}：条目「${it.title}」的发布日期 ${it.date} 不在 ${start} — ${end} 之内`);
    }
    for (const l of it.links) {
      if (!/^https?:\/\//.test(l.href)) fail(`${file}：条目「${it.title}」的链接不是 http(s)：${l.href}`);
    }
  }

  const headline = fm.headline || "";
  if (!headline) warn(`${file}：Front Matter 未提供 headline（本周主线），首屏会留空`);
  const plainHeadline = stripBold(headline);
  const summary = fm.summary
    ? stripBold(fm.summary)
    : plainHeadline.length > 56 ? plainHeadline.slice(0, 54).trim() + "…" : plainHeadline;
  if (!fm.summary) warn(`${file}：Front Matter 未提供 summary，已从 headline 截取`);

  const readMinutes = Number(fm.readMinutes) || undefined;

  const issue = {
    start,
    end,
    readMinutes,
    md: `data/${file}`,
    headline: inline(headline, "em"),
    summary,
    items,
    conclusion
  };
  if (extras.length) issue.extras = extras;

  return {
    issue,
    manifest: {
      no: 0,
      week,
      start,
      end,
      title: h1 || `AI 动态周报 · ${start} — ${mdShort(end)}`,
      summary,
      readMinutes: readMinutes || null,
      items: items.length,
      links: items.reduce((n, x) => n + x.links.length, 0) + extras.reduce((n, x) => n + x.links.length, 0),
      categories: derivedCats,
      file: `data/${file}`
    }
  };
}

/* ---------------- 构建 ---------------- */

function buildAll() {
  const files = fs
    .readdirSync(DATA_DIR)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort();

  if (!files.length) fail("data/ 下没有找到 YYYY-MM-DD.md 形式的摘要文件");

  const parsed = files
    .map(parseIssue)
    .sort((a, b) => (a.issue.end < b.issue.end ? -1 : a.issue.end > b.issue.end ? 1 : 0));

  const seen = new Map();
  parsed.forEach((p, i) => {
    p.issue.no = i + 1;
    p.manifest.no = i + 1;
    if (seen.has(p.issue.end)) fail(`${p.manifest.file} 与 ${seen.get(p.issue.end)} 的覆盖周期结束日重复（${p.issue.end}）`);
    seen.set(p.issue.end, p.manifest.file);
  });

  const manifest = {
    site: "AI 动态周报",
    updated: parsed.length ? parsed[parsed.length - 1].issue.end : null,
    source: "data/*.md（Front Matter + 正文）",
    generatedBy: "tools/build.mjs",
    categories: Object.entries(CATEGORIES).map(([key, label]) => ({ key, label })),
    issues: parsed.map((p) => p.manifest)
  };

  const bundle = {
    meta: {
      categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, { label: v }]))
    },
    issues: parsed.map((p) => {
      const o = { no: p.issue.no, start: p.issue.start, end: p.issue.end };
      if (p.issue.readMinutes) o.readMinutes = p.issue.readMinutes;
      o.md = p.issue.md;
      o.headline = p.issue.headline;
      o.summary = p.issue.summary;
      o.items = p.issue.items;
      if (p.issue.extras) o.extras = p.issue.extras;
      if (p.issue.conclusion) o.conclusion = p.issue.conclusion;
      return o;
    })
  };

  return {
    files,
    manifest: JSON.stringify(manifest, null, 2) + "\n",
    issues: JSON.stringify(bundle, null, 2) + "\n"
  };
}

/* ---------------- 输出 ---------------- */

const result = buildAll();
const errors = problems.filter((p) => p.level === "error");
const warnings = problems.filter((p) => p.level === "warn");

const readIf = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n") : null);

const changed = [];
if (readIf(OUT_MANIFEST) !== result.manifest) changed.push("data/index.json");
if (readIf(OUT_ISSUES) !== result.issues) changed.push("data/issues.json");

if (CHECK) {
  warnings.forEach((p) => console.warn("  ! " + p.msg));
  errors.forEach((p) => console.error("  ✗ " + p.msg));
  if (changed.length) errors.push({ msg: `${changed.join("、")} 与 Markdown 不同步，请运行：node tools/build.mjs` });
  if (errors.length) {
    console.error("\n✗ 检测未通过（" + errors.length + " 项，未写入任何文件）");
    process.exit(1);
  }
  console.log(`✓ 检测通过：${result.files.length} 期，产物与 Markdown 同步`);
  process.exit(0);
}

warnings.forEach((p) => console.warn("  ! " + p.msg));
if (errors.length) {
  errors.forEach((p) => console.error("  ✗ " + p.msg));
  console.error("\n✗ 有 " + errors.length + " 个错误，已中止，未写入任何文件");
  process.exit(1);
}

if (changed.includes("data/index.json")) fs.writeFileSync(OUT_MANIFEST, result.manifest, "utf8");
if (changed.includes("data/issues.json")) fs.writeFileSync(OUT_ISSUES, result.issues, "utf8");

const mf = JSON.parse(result.manifest);
console.log(changed.length ? `✓ 已更新 ${changed.join("、")}` : "✓ 产物已是最新，无需改动");
console.log(
  "  " + mf.issues.length + " 期 · " +
  mf.issues.map((i) => `No.${pad2(i.no)} ${i.week}（${i.items} 条 / ${i.links} 链接）`).join(" / ")
);
