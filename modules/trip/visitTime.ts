// [여행루트] 들를 시각(Stop.visitTime)을 저장하는 임시 길 — 메모 칸 앞에 표식으로 붙인다. (2026-11-16)
//
// 왜: 달력 팝업에서 적은 "10:00"이 저장하면 사라졌다(Codex 검증 치명). 정식 자리는 0007(시간표) 마이그레이션의
//   stops.visit_time 칸인데, 아직 DB 마이그레이션이 적용되지 않은 상태라 **기존 note 칸**에 실어 보낸다.
//   저장(tripToPayload)에서 붙이고, 불러오기(loadedToTrip)에서 떼어 visitTime 으로 되돌린다 → 화면의 메모에는 안 보인다.
// 0007 이 생기면 이 파일의 두 함수만 걷어내면 된다(표식이 붙은 기존 행은 decode 로 한 번 옮겨 담으면 된다).
//
// 표식은 사람이 메모 첫머리에 칠 일이 거의 없는 "⏰HH:MM " 이다.

const MARK = "⏰";
const PREFIX_RE = /^⏰([01]\d|2[0-3]):([0-5]\d) ?/;

/** 저장용 note — 시각이 있으면 앞에 표식을 붙인다. 메모가 비었으면 표식만. */
export function encodeNote(note: string | null, visitTime: string | undefined): string | null {
  if (!visitTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(visitTime)) return note;
  return `${MARK}${visitTime} ${note ?? ""}`.trimEnd();
}

/** 불러온 note → 화면의 메모 + 시각. 표식이 없으면 그대로. */
export function decodeNote(raw: string | null): { note: string | null; visitTime?: string } {
  if (!raw) return { note: raw };
  const m = PREFIX_RE.exec(raw);
  if (!m) return { note: raw };
  const rest = raw.slice(m[0].length);
  return { note: rest.length > 0 ? rest : null, visitTime: `${m[1]}:${m[2]}` };
}
