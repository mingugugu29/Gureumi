#!/usr/bin/env node
// [진단] 지금 가진 기상청 인증키로 **어떤 API가 열려 있는지** 훑는다.
//
// 왜 필요한가: 기상청은 "키가 유효한 것"과 "그 API를 활용신청한 것"이 별개다.
//   키가 멀쩡해도 신청 안 한 API는 403을 준다. 그런데 403 메시지만 봐서는
//   "내가 신청한 게 이게 아니었나?" 를 알 수 없다. 그래서 한 번에 여러 개를 찔러 보고
//   **열린 것과 막힌 것을 같이** 보여준다 — 무엇을 신청했는지가 그대로 드러난다.
//
//   실행: npm run check:kma
//
// ⚠️ 이 스크립트는 키를 절대 출력하지 않는다(앞 4자·뒤 4자만). 로그를 남에게 보여도 된다.
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

/** 앱과 같은 순서로 키를 찾는다: 저장소 > 환경변수. */
function readKey() {
  try {
    const raw = fs.readFileSync(path.join(ROOT, ".runtime-keys.json"), "utf8");
    const v = JSON.parse(raw).KMA_AUTH_KEY;
    if (v) return { value: v, from: ".runtime-keys.json (설정 화면 입력)" };
  } catch {
    // 파일이 없으면 환경변수로 넘어간다
  }
  try {
    const env = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8");
    const m = env.match(/^KMA_AUTH_KEY=(.*)$/m);
    const v = m?.[1]?.trim();
    if (v) return { value: v, from: ".env.local" };
  } catch {
    // 없으면 아래에서 안내한다
  }
  return null;
}

function fingerprint(key) {
  return key.length <= 8
    ? "•".repeat(key.length)
    : `${key.slice(0, 4)}${"•".repeat(Math.min(key.length - 8, 12))}${key.slice(-4)}`;
}

/** 오늘 날짜(KST). 단기예보는 발표 시각 기준이라 날짜가 맞아야 한다. */
function todayKst() {
  return new Date(Date.now() + 9 * 3600 * 1000)
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, "");
}

const HUB = "https://apihub.kma.go.kr/api";

function targets(ymd) {
  return [
    {
      name: "단기예보(동네예보) getVilageFcst",
      need: true, // 앱이 실제로 쓰는 것
      url: `${HUB}/typ02/openApi/VilageFcstInfoService_2.0/getVilageFcst?pageNo=1&numOfRows=1&dataType=JSON&base_date=${ymd}&base_time=0500&nx=60&ny=127`,
    },
    {
      name: "초단기실황 getUltraSrtNcst",
      url: `${HUB}/typ02/openApi/VilageFcstInfoService_2.0/getUltraSrtNcst?pageNo=1&numOfRows=1&dataType=JSON&base_date=${ymd}&base_time=0500&nx=60&ny=127`,
    },
    {
      name: "초단기예보 getUltraSrtFcst",
      url: `${HUB}/typ02/openApi/VilageFcstInfoService_2.0/getUltraSrtFcst?pageNo=1&numOfRows=1&dataType=JSON&base_date=${ymd}&base_time=0530&nx=60&ny=127`,
    },
    {
      name: "중기기온 getMidTa (3~10일 예보)",
      url: `${HUB}/typ02/openApi/MidFcstInfoService/getMidTa?pageNo=1&numOfRows=1&dataType=JSON&regId=11B10101&tmFc=${ymd}0600`,
    },
    {
      name: "세계기상 GTS gts_syn1",
      url: `${HUB}/typ01/url/gts_syn1.php?tm=202211301200&dtm=3&stn=47&help=1`,
    },
    {
      name: "지상관측 kma_sfctm2",
      url: `${HUB}/typ01/url/kma_sfctm2.php?tm=202211300900&stn=108&help=1`,
    },
  ];
}

/** 응답 한 덩어리를 세 가지 중 하나로 읽는다. */
function verdictOf(status, text) {
  if (text.includes("활용신청이 필요한")) return { mark: "❌", label: "활용신청 안 됨" };
  if (text.includes('"resultCode":"00"') || text.includes("#START7777"))
    return { mark: "✅", label: "열려 있음" };
  const brief = text.replace(/\s+/g, " ").slice(0, 80);
  return { mark: "⚠️", label: `HTTP ${status} — ${brief}` };
}

async function main() {
  const key = readKey();
  if (!key) {
    console.log("기상청 인증키를 찾지 못했습니다.");
    console.log("  → http://localhost:3000/settings 에서 넣거나 .env.local 에 KMA_AUTH_KEY 를 두세요.");
    process.exitCode = 1;
    return;
  }

  console.log(`\n기상청 인증키 ${fingerprint(key.value)} (${key.value.length}자)`);
  console.log(`출처: ${key.from}`);
  console.log("→ apihub.kma.go.kr 마이페이지의 인증키와 앞 4자·뒤 4자가 같은지 비교해 보세요.\n");

  const ymd = todayKst();
  let needOk = false;

  for (const t of targets(ymd)) {
    let v;
    try {
      const res = await fetch(`${t.url}&authKey=${encodeURIComponent(key.value)}`);
      v = verdictOf(res.status, await res.text());
    } catch (err) {
      v = { mark: "⚠️", label: `호출 실패 — ${err.message}` };
    }
    if (t.need && v.mark === "✅") needOk = true;
    console.log(`  ${v.mark} ${t.name.padEnd(34)} ${v.label}`);
  }

  console.log("");
  if (needOk) {
    console.log("✅ 앱이 쓰는 '단기예보 조회서비스'가 열려 있습니다. 날씨가 떠야 정상입니다.");
    console.log("   안 뜨면 여행 날짜를 보세요 — 단기예보는 **3일치**뿐입니다.");
  } else {
    console.log("❌ 앱이 쓰는 '단기예보 조회서비스'가 아직 막혀 있습니다.");
    console.log("   위에서 ✅ 인 줄이 실제로 신청된 API입니다. 그게 단기예보가 아니라면,");
    console.log("   apihub.kma.go.kr → 마이페이지 → 오픈API 신청현황 에서");
    console.log("   '단기예보 조회서비스'가 **승인**까지 됐는지 확인하세요(신청만으론 403).");
  }
  console.log("");
}

await main();
