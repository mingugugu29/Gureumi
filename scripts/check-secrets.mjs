// [안전] 커밋/업로드 전 비밀값 유출 점검. (S1)
//
// 왜 필요한가: 이 저장소는 앞으로 GitHub(+Figma 연동)에 올라간다.
//   .gitignore 를 믿는 것과, 실제로 안 올라가는지 확인하는 것은 다르다.
//   이 스크립트는 **git 이 추적할 파일들만** 뒤져서 키처럼 생긴 문자열을 찾는다.
//
// 사용법:  npm run check:secrets
// 종료코드: 0 = 깨끗함 / 1 = 의심 발견(업로드 중단할 것)

import { execSync } from "node:child_process";
import { readFileSync, existsSync, statSync } from "node:fs";

/** 반드시 추적되지 않아야 하는 파일들. */
const MUST_BE_IGNORED = [".env", ".env.local", ".runtime-keys.json"];

/** 키처럼 생긴 패턴. 이름이 아니라 **값의 생김새**를 본다. */
const PATTERNS = [
  { name: "Google API 키", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: "Supabase service_role JWT", re: /\bey[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { name: "Google OAuth 클라이언트 시크릿", re: /\bGOCSPX-[A-Za-z0-9_-]{20,}\b/g },
  { name: "개인키 블록", re: /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g },
];

/** 값이 아니라 설명으로 등장하는 자리 — 예시 파일과 문서는 패턴만 느슨히 본다. */
const DOC_LIKE = /\.(md|example)$/i;

/** 바이너리/대용량은 건너뛴다. */
const SKIP_EXT = /\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf|pdf|lock)$/i;
const MAX_BYTES = 2_000_000;

function git(cmd) {
  return execSync(`git ${cmd}`, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function isGitRepo() {
  try {
    git("rev-parse --is-inside-work-tree");
    return true;
  } catch {
    return false;
  }
}

let problems = 0;

function report(msg) {
  problems++;
  console.log(`🚨 ${msg}`);
}

if (!isGitRepo()) {
  console.log("ℹ️  아직 git 저장소가 아닙니다. .gitignore 규칙만 확인합니다.\n");
  for (const f of MUST_BE_IGNORED) {
    const ignored = readFileSync(".gitignore", "utf8")
      .split(/\r?\n/)
      .some((line) => line.trim() === f || line.trim() === `/${f}`);
    console.log(`  ${ignored ? "✅" : "🚨"} ${f} ${ignored ? "— .gitignore 에 있음" : "— .gitignore 에 없음!"}`);
    if (!ignored) problems++;
  }
  process.exit(problems === 0 ? 0 : 1);
}

// ── 1. 비밀 파일이 추적되고 있지 않은지 ────────────────────────
const tracked = git("ls-files").split(/\r?\n/).filter(Boolean);
for (const f of MUST_BE_IGNORED) {
  if (tracked.includes(f)) {
    report(`${f} 가 git에 추적되고 있습니다. 즉시 'git rm --cached ${f}' 하세요.`);
  } else if (existsSync(f)) {
    console.log(`✅ ${f} — 존재하지만 추적되지 않음(정상)`);
  }
}

// ── 2. 추적 중인 파일 안에 키처럼 생긴 값이 있는지 ──────────────
for (const file of tracked) {
  if (SKIP_EXT.test(file)) continue;
  let st;
  try {
    st = statSync(file);
  } catch {
    continue; // 삭제 예정 파일 등
  }
  if (!st.isFile() || st.size > MAX_BYTES) continue;

  const text = readFileSync(file, "utf8");
  for (const { name, re } of PATTERNS) {
    const hits = text.match(re);
    if (!hits) continue;
    // 문서/예시 파일의 자리표시자(AIzaSy... 같은 말줄임)는 패턴에 안 걸리므로,
    // 여기까지 왔다면 실제 길이의 값이 박혀 있다는 뜻이다.
    const where = DOC_LIKE.test(file) ? "(문서 파일이지만 실제 값 형태)" : "";
    report(`${file} — ${name} ${hits.length}건 발견 ${where}`);
  }
}

// ── 3. 커밋 이력에 .env 가 들어간 적 있는지 ─────────────────────
try {
  const everTracked = git("log --all --name-only --pretty=format: -- .env .env.local .runtime-keys.json")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (everTracked.length > 0) {
    report(
      `과거 커밋에 비밀 파일이 포함된 적이 있습니다: ${[...new Set(everTracked)].join(", ")}\n` +
        `   → 이미 올라갔다면 해당 키를 **전부 재발급**하세요. 이력 삭제만으로는 부족합니다.`,
    );
  }
} catch {
  // 커밋이 하나도 없는 저장소 — 확인할 이력 없음
}

console.log("");
if (problems === 0) {
  console.log("✅ 깨끗합니다. 업로드해도 됩니다.");
  console.log("   (참고: NEXT_PUBLIC_ 지도 브라우저 키는 설계상 브라우저에 노출됩니다.");
  console.log("    값 숨김이 아니라 Google Cloud 의 HTTP 리퍼러 제한으로 보호하세요.)");
  process.exit(0);
}
console.log(`❌ ${problems}건 — 업로드하기 전에 해결하세요.`);
process.exit(1);
