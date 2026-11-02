// [설정] 앱 진입 관문 테스트. (S2)
//
// 관문이 잘못 서면 앱이 영영 안 열린다 — 특히 "배포본에서는 절대 막지 않는다"가 핵심.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeStore } from "@/modules/settings/keyStore";
import {
  RECOMMENDED_KEYS,
  REQUIRED_KEYS,
  setupState,
} from "@/modules/settings/gate";

let dir: string;
let originalCwd: string;
const savedEnv: Record<string, string | undefined> = {};

const ENV_NAMES = [
  "NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY",
  "NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID",
  "GOOGLE_PLACES_API_KEY",
  "KMA_AUTH_KEY",
];

/** 모든 키를 채워 "완전 설정" 상태로 만든다. */
function fillAll() {
  writeStore({
    GOOGLE_MAPS_BROWSER_KEY: "browser",
    GOOGLE_PLACES_API_KEY: "places",
    KMA_AUTH_KEY: "kma",
  });
}

beforeEach(() => {
  originalCwd = process.cwd();
  dir = mkdtempSync(join(tmpdir(), "gate-"));
  process.chdir(dir);
  for (const n of ENV_NAMES) {
    savedEnv[n] = process.env[n];
    delete process.env[n];
  }
});

afterEach(() => {
  process.chdir(originalCwd);
  rmSync(dir, { recursive: true, force: true });
  for (const n of ENV_NAMES) {
    if (savedEnv[n] === undefined) delete process.env[n];
    else process.env[n] = savedEnv[n];
  }
});

describe("키 분류", () => {
  it("지도 브라우저 키만 필수다", () => {
    expect([...REQUIRED_KEYS]).toEqual(["GOOGLE_MAPS_BROWSER_KEY"]);
  });

  it("Map ID는 채근하지 않는다(없으면 데모 스타일로 폴백되므로)", () => {
    const all = [...REQUIRED_KEYS, ...RECOMMENDED_KEYS];
    expect(all).not.toContain("GOOGLE_MAPS_MAP_ID");
  });
});

describe("setupState — 무엇이 비었는지", () => {
  it("아무것도 없으면 필수·선택 모두 비었다고 본다", () => {
    const s = setupState(false);
    expect(s.missingRequired).toEqual(["GOOGLE_MAPS_BROWSER_KEY"]);
    expect(s.missingRecommended).toEqual([
      "GOOGLE_PLACES_API_KEY",
      "KMA_AUTH_KEY",
    ]);
    expect(s.incomplete).toBe(true);
    expect(s.blocked).toBe(true);
  });

  it("전부 채우면 관문이 열린다", () => {
    fillAll();
    const s = setupState(false);
    expect(s.incomplete).toBe(false);
    expect(s.blocked).toBe(false);
  });

  it("환경변수로 채워도 인정한다(.env.local 쓰던 사람을 막지 않는다)", () => {
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY = "from-env";
    process.env.GOOGLE_PLACES_API_KEY = "from-env";
    process.env.KMA_AUTH_KEY = "from-env";
    expect(setupState(false).blocked).toBe(false);
  });

  it("필수는 있고 선택만 비면, 여전히 한 번은 보여준다", () => {
    writeStore({ GOOGLE_MAPS_BROWSER_KEY: "browser" });
    const s = setupState(false);
    expect(s.missingRequired).toEqual([]);
    expect(s.missingRecommended.length).toBeGreaterThan(0);
    expect(s.blocked).toBe(true);
  });
});

describe("건너뛰기", () => {
  it("건너뛰면 키가 비어 있어도 앱으로 들어간다", () => {
    const s = setupState(true);
    expect(s.incomplete).toBe(true); // 비어 있다는 사실 자체는 숨기지 않는다
    expect(s.blocked).toBe(false);
  });

  it("건너뛰어도 무엇이 비었는지는 그대로 보고한다", () => {
    expect(setupState(true).missingRequired).toEqual([
      "GOOGLE_MAPS_BROWSER_KEY",
    ]);
  });
});

describe("🔒 배포 환경에서는 절대 막지 않는다", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("production 이면 키가 하나도 없어도 blocked=false", () => {
    vi.stubEnv("NODE_ENV", "production");
    const s = setupState(false);
    expect(s.incomplete).toBe(true);
    expect(s.blocked).toBe(false);
  });

  it("development 로 돌아오면 다시 막는다", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(setupState(false).blocked).toBe(true);
  });
});
