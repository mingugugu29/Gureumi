// [유튜버 맛집] 영상 제목·설명란에서 가게 이름·주소를 **규칙으로만** 뽑는다. 순수함수(단위 테스트 대상). (2026-11-13)
//
// 오너 결정: AI 없이 규칙만. 그래서 놓치는 건 놓친다 — 지어내지 않는다.
//   자막은 영상 주인만 받을 수 있어(YouTube API 규칙) 제목·설명란만 본다.
//
// 먹방·여행 유튜버 설명란에 흔한 모양
//   📍상호명: 은행골            ▶ 가게: 은행골            [은행골]
//   📍주소: 서울 강남구 …       주소 : 서울 강남구 …      서울 강남구 … (주소만 한 줄)
//   은행골 - 서울 강남구 테헤란로 123   (이름 - 주소 한 줄)
// 지도 링크(naver.me 등)는 짧은 주소라 풀려면 네트워크가 필요하다 — 이름·주소가 없으면 버린다.

export interface VideoText {
  videoId: string;
  title: string;
  description: string;
}

export interface PlaceCandidate {
  /** 가게 이름. 주소만 있는 줄이면 null(그때는 주소로만 찾는다). */
  name: string | null;
  address: string | null;
  videoId: string;
}

/** 이름 앞에 붙는 꼬리표. "상호명 :", "📍가게명", "▶식당" … */
const NAME_LABEL = /^(?:[\p{Extended_Pictographic}️▶►▷•·\-\*#\[【\s]*)(?:상호명|상호|가게명|가게|식당명|식당|매장명|매장|업체명|가게 이름|장소명|맛집|place|store|restaurant)\s*[:：\]】)\-]?\s*(.+)$/iu;
/** 주소 앞 꼬리표. */
const ADDRESS_LABEL = /^(?:[\p{Extended_Pictographic}️▶►▷•·\-\*#\[【\s]*)(?:주소|위치|location|address)\s*[:：\]】)\-]?\s*(.+)$/iu;
/** 한국 주소처럼 생겼는가 — 시·도로 시작하고 시/군/구가 뒤따른다. */
const KOREAN_ADDRESS =
  /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|충청북도|충청남도|전북|전남|전라북도|전라남도|경북|경남|경상북도|경상남도|제주)(?:특별시|광역시|특별자치시|특별자치도|도|시)?\s+[가-힣0-9]+(?:시|군|구)(?:\s+[가-힣0-9]+(?:구|읍|면|동|로|길|가))?[^\n]*/u;
/** 이름 뒤에 주소가 같은 줄로 붙은 경우: "은행골 - 서울 강남구 …", "은행골(서울 강남구 …)" */
const NAME_THEN_ADDRESS = /^(?:[\p{Extended_Pictographic}️▶►▷•·\-\*#\d.)\s]*)([^\n:：(（\-–—|]{2,30}?)\s*(?:[-–—|:：]|\(|（)\s*((서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)[^\n)）]*)/u;

const MAX_NAME = 40;
const MAX_ADDRESS = 120;

/** 장식(이모지·괄호·따옴표)을 걷어내고 길이를 자른다. 비면 null. */
function clean(text: string | undefined, max: number): string | null {
  if (!text) return null;
  const value = text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[\p{Extended_Pictographic}️]/gu, "")
    .replace(/^[\s"'“”‘’\[\]【】()（）:：\-–—|]+|[\s"'“”‘’\[\]【】()（）:：\-–—|.,]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (value.length < 2) return null;
  return value.slice(0, max);
}

/** 주소 줄에서 주소 부분만(뒤에 붙은 전화·영업시간 등은 자른다). */
function addressFrom(text: string): string | null {
  const hit = KOREAN_ADDRESS.exec(text);
  if (!hit) return null;
  const cut = hit[0].split(/\s*(?:☎|📞|tel|TEL|전화|영업|\||\/\s|※)/)[0];
  return clean(cut, MAX_ADDRESS);
}

/** 이름처럼 쓸 수 없는 말 — 꼬리표만 있고 내용이 빈 줄, 안내 문구 등. */
function looksLikeName(name: string): boolean {
  if (/^(정보|안내|위치|주소|영업시간|메뉴|가격|전화|협찬|광고|문의)$/.test(name)) return false;
  if (/[?？!！]{2,}|구독|좋아요|알림|채널|인스타|instagram|문의|비즈니스|business/i.test(name)) return false;
  return true;
}

/**
 * 영상 하나에서 후보를 뽑는다. 이름 줄 바로 뒤 3줄 안의 주소는 그 이름과 짝지어진다.
 * 같은 영상에서 같은 이름·주소는 한 번만.
 */
export function extractFromVideo(video: VideoText): PlaceCandidate[] {
  const out: PlaceCandidate[] = [];
  const seen = new Set<string>();
  const push = (name: string | null, address: string | null) => {
    if (!name && !address) return;
    if (name && !looksLikeName(name)) name = null;
    if (!name && !address) return;
    const key = `${name ?? ""}|${address ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ name, address, videoId: video.videoId });
  };

  const lines = video.description.split(/\r?\n/).map((l) => l.trim());
  let pendingName: { name: string; at: number } | null = null;

  lines.forEach((line, i) => {
    if (!line) return;
    const nameHit = NAME_LABEL.exec(line);
    if (nameHit) {
      if (pendingName) push(pendingName.name, null); // 주소 없이 끝난 앞 가게
      const inline = addressFrom(nameHit[1]);
      const name = clean(inline ? nameHit[1].replace(KOREAN_ADDRESS, "") : nameHit[1], MAX_NAME);
      if (name && inline) push(name, inline);
      else pendingName = name ? { name, at: i } : null;
      return;
    }
    const addressHit = ADDRESS_LABEL.exec(line);
    const address = addressHit ? (addressFrom(addressHit[1]) ?? clean(addressHit[1], MAX_ADDRESS)) : null;
    if (address) {
      if (pendingName && i - pendingName.at <= 3) {
        push(pendingName.name, address);
        pendingName = null;
      } else push(null, address);
      return;
    }
    const pair = NAME_THEN_ADDRESS.exec(line);
    if (pair) {
      const name = clean(pair[1], MAX_NAME);
      const addr = addressFrom(pair[2]);
      if (addr) {
        if (pendingName) push(pendingName.name, null);
        pendingName = null;
        push(name, addr);
        return;
      }
    }
    // 꼬리표 없이 주소만 한 줄
    const bare = addressFrom(line);
    if (bare && line.length - bare.length < 15) {
      if (pendingName && i - pendingName.at <= 3) {
        push(pendingName.name, bare);
        pendingName = null;
      } else push(null, bare);
    }
  });
  if (pendingName) push((pendingName as { name: string }).name, null);

  // 이름이 하나도 없으면 제목의 [가게] 모양을 본다: "[은행골] 참치 먹방" → 은행골
  if (!out.some((c) => c.name)) {
    const bracket = /[\[【]([^\]】]{2,20})[\]】]/.exec(video.title)?.[1];
    const name = clean(bracket, MAX_NAME);
    if (name && looksLikeName(name)) {
      const firstAddress = out.find((c) => c.address && !c.name);
      if (firstAddress) firstAddress.name = name;
      else if (out.length === 0) {
        // 제목 이름만으로는 어디인지 알 수 없다 — 주소가 하나도 없으면 후보로 쓰지 않는다
      }
    }
  }
  return out;
}

/** 여러 영상 → 후보. 같은 가게(이름+주소)는 영상 id 를 모아 하나로. */
export interface MergedCandidate {
  name: string | null;
  address: string | null;
  videoIds: string[];
}

export function extractFromVideos(videos: readonly VideoText[]): MergedCandidate[] {
  const byKey = new Map<string, MergedCandidate>();
  for (const v of videos) {
    for (const c of extractFromVideo(v)) {
      const key = `${(c.name ?? "").replace(/\s/g, "")}|${(c.address ?? "").replace(/\s/g, "")}`;
      const hit = byKey.get(key);
      if (hit) {
        if (!hit.videoIds.includes(c.videoId)) hit.videoIds.push(c.videoId);
      } else byKey.set(key, { name: c.name, address: c.address, videoIds: [c.videoId] });
    }
  }
  return [...byKey.values()];
}

/**
 * 장소 검색에 넣을 문장. 이름+주소가 가장 정확하고, 주소만 있으면 주소로.
 * 이름만 있으면 **기준 위치 근처에서만** 찾고(approximate) 화면에 "다른 지점일 수 있어요"를 붙인다 —
 *   전국에 같은 이름이 많아서, 근처에서 찾은 게 그 영상의 가게라고 장담할 수 없다.
 */
export function searchQueryFor(c: Pick<MergedCandidate, "name" | "address">): { query: string; approximate: boolean } | null {
  if (c.name && c.address) return { query: `${c.name} ${c.address}`, approximate: false };
  if (c.address) return { query: c.address, approximate: false };
  if (c.name) return { query: c.name, approximate: true };
  return null;
}
