// [설정] 런타임 키 저장소 — 서버 전용. (S1)
//
// 왜 파일인가: 오너가 자기 PC에서 혼자 돌리는 개발 환경에서,
//   `.env.local` 을 직접 고치고 dev 서버를 재시작하는 왕복을 없애는 게 목적이다.
//   저장 즉시 다음 요청부터 반영된다(모듈 캐시를 쓰지 않고 매번 파일을 읽는다).
//
// 🔒 안전장치
//   - 이 파일은 `node:fs` 를 쓰므로 **클라이언트에서 import 하면 안 된다.**
//   - 저장 파일은 .gitignore 에 등록돼 있다(커밋 금지).
//   - 호출부(API 라우트)가 `assertSettingsEnabled()` 로 배포환경을 차단한다.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  KEY_SPECS,
  maskValue,
  specOf,
  type KeyId,
  type KeyStatus,
} from "./keySpec";

const STORE_FILE = ".runtime-keys.json";

function storePath(): string {
  return join(process.cwd(), STORE_FILE);
}

/** 개발 환경에서만 설정 화면을 연다. 배포본에서는 존재 자체를 숨긴다. */
export function isSettingsEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

/** 배포환경이면 throw. API 라우트 첫 줄에서 호출한다. */
export function assertSettingsEnabled(): void {
  if (!isSettingsEnabled()) {
    throw new Error("설정 화면은 개발 환경에서만 사용할 수 있습니다.");
  }
}

type StoreShape = Partial<Record<KeyId, string>>;

/**
 * 저장 파일을 읽는다. 없거나 깨졌으면 빈 객체.
 * 캐시하지 않는다 — 저장 직후 재시작 없이 반영되는 게 이 기능의 핵심이기 때문.
 */
export function readStore(): StoreShape {
  const path = storePath();
  if (!existsSync(path)) return {};
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (typeof parsed !== "object" || parsed === null) return {};
    const out: StoreShape = {};
    for (const spec of KEY_SPECS) {
      const v = (parsed as Record<string, unknown>)[spec.id];
      if (typeof v === "string" && v.trim().length > 0) out[spec.id] = v.trim();
    }
    return out;
  } catch {
    // 손상된 파일 때문에 앱 전체가 죽지 않게 한다. 키가 없는 것과 같이 취급.
    return {};
  }
}

/** 넘어온 항목만 덮어쓰고 나머지는 보존한다. 빈 문자열은 "삭제"로 해석. */
export function writeStore(patch: StoreShape): StoreShape {
  const next: StoreShape = { ...readStore() };
  for (const spec of KEY_SPECS) {
    if (!(spec.id in patch)) continue;
    const raw = patch[spec.id];
    const trimmed = (raw ?? "").trim();
    if (trimmed.length === 0) delete next[spec.id];
    else next[spec.id] = trimmed;
  }
  writeFileSync(storePath(), `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

/**
 * 실제로 쓸 값. 저장소 → 환경변수 순으로 찾는다.
 * 저장소를 먼저 보는 이유: 앱에서 방금 넣은 값이 `.env.local` 보다 우선이어야
 * "입력했는데 왜 안 바뀌지?" 가 생기지 않는다.
 */
export function resolveKey(id: KeyId): string | null {
  const stored = readStore()[id];
  if (stored) return stored;
  const fromEnv = process.env[specOf(id).envName];
  if (typeof fromEnv === "string" && fromEnv.trim().length > 0) {
    return fromEnv.trim();
  }
  return null;
}

/** 화면에 뿌릴 상태 목록. 비밀키는 마스킹해서 내보낸다. */
export function keyStatuses(): KeyStatus[] {
  const store = readStore();
  return KEY_SPECS.map((spec) => {
    const stored = store[spec.id];
    const fromEnv = (process.env[spec.envName] ?? "").trim();
    const value = stored ?? (fromEnv.length > 0 ? fromEnv : "");
    const source = stored ? "store" : fromEnv.length > 0 ? "env" : "none";
    return {
      id: spec.id,
      source,
      preview: value === "" ? "" : spec.secret ? maskValue(value) : value,
      length: value.length,
    };
  });
}

/**
 * Places 서버 키. 저장소 → 환경변수 순으로 찾고, 없으면 throw.
 * 기존 `serverEnv().GOOGLE_PLACES_API_KEY` 와 **같은 throw 의미**를 유지한다
 * (호출부의 try/catch 폴백이 그대로 동작하도록).
 */
export function placesApiKey(): string {
  const key = resolveKey("GOOGLE_PLACES_API_KEY");
  if (!key) throw new Error("GOOGLE_PLACES_API_KEY 가 설정되지 않았습니다.");
  return key;
}

/**
 * Routes(경로·이동시간) 서버 키. 전용 키가 없으면 **장소 서버 키로 떨어진다** —
 * 기획서 §8-3 은 서버 키 하나(Places/Routes/Geocoding)를 전제하므로, 그 키에
 * Routes API 를 함께 허용해 둔 오너는 키를 두 번 넣을 이유가 없다.
 *
 * `placesApiKey()` 와 달리 **throw 하지 않는다.** 이동시간은 키가 없어도 추정치로
 * 나오는 기능이라, 키 없음은 오류가 아니라 "덮어쓸 값이 없음"이다(날씨와 같은 취급).
 */
export function routesApiKey(): string | null {
  return resolveKey("GOOGLE_ROUTES_API_KEY") ?? resolveKey("GOOGLE_PLACES_API_KEY");
}
