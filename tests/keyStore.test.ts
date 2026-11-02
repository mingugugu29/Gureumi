// [설정] 런타임 키 저장소 테스트. (S1)
//
// 저장소는 process.cwd() 기준으로 파일을 읽고 쓰므로,
// 테스트마다 임시 디렉터리로 chdir 해서 실제 프로젝트 파일을 건드리지 않는다.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { maskValue } from "@/modules/settings/keySpec";
import {
  isSettingsEnabled,
  keyStatuses,
  placesApiKey,
  readStore,
  resolveKey,
  writeStore,
} from "@/modules/settings/keyStore";

const STORE = ".runtime-keys.json";

let dir: string;
let originalCwd: string;
const savedEnv: Record<string, string | undefined> = {};

const ENV_NAMES = [
  "NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY",
  "NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID",
  "GOOGLE_PLACES_API_KEY",
  "KMA_AUTH_KEY",
];

beforeEach(() => {
  originalCwd = process.cwd();
  dir = mkdtempSync(join(tmpdir(), "keystore-"));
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

describe("maskValue", () => {
  it("빈 값은 빈 문자열", () => {
    expect(maskValue("")).toBe("");
    expect(maskValue("   ")).toBe("");
  });

  it("짧은 값은 전부 가린다(앞뒤 노출 금지)", () => {
    expect(maskValue("abc123")).toBe("••••••");
  });

  it("긴 값은 앞 4자·뒤 4자만 남긴다", () => {
    const masked = maskValue("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    expect(masked.startsWith("ABCD")).toBe(true);
    expect(masked.endsWith("WXYZ")).toBe(true);
    expect(masked).toContain("•");
  });

  it("마스킹 결과로 원문을 복원할 수 없다(길이도 그대로 드러내지 않는다)", () => {
    const long = "x".repeat(200);
    expect(maskValue(long).length).toBeLessThan(long.length);
  });
});

describe("writeStore / readStore", () => {
  it("저장한 값을 그대로 돌려준다", () => {
    writeStore({ KMA_AUTH_KEY: "abc" });
    expect(readStore().KMA_AUTH_KEY).toBe("abc");
  });

  it("넘기지 않은 키는 보존한다", () => {
    writeStore({ KMA_AUTH_KEY: "abc" });
    writeStore({ GOOGLE_PLACES_API_KEY: "xyz" });
    const store = readStore();
    expect(store.KMA_AUTH_KEY).toBe("abc");
    expect(store.GOOGLE_PLACES_API_KEY).toBe("xyz");
  });

  it("빈 문자열은 삭제로 해석한다", () => {
    writeStore({ KMA_AUTH_KEY: "abc" });
    writeStore({ KMA_AUTH_KEY: "" });
    expect(readStore().KMA_AUTH_KEY).toBeUndefined();
  });

  it("앞뒤 공백은 잘라낸다(복붙 사고 방지)", () => {
    writeStore({ KMA_AUTH_KEY: "  abc  " });
    expect(readStore().KMA_AUTH_KEY).toBe("abc");
  });

  it("공백만 넣으면 삭제로 본다", () => {
    writeStore({ KMA_AUTH_KEY: "abc" });
    writeStore({ KMA_AUTH_KEY: "   " });
    expect(readStore().KMA_AUTH_KEY).toBeUndefined();
  });

  it("파일이 깨져 있어도 앱을 죽이지 않고 빈 값으로 취급한다", () => {
    writeFileSync(join(dir, STORE), "{{{ 깨진 JSON", "utf8");
    expect(readStore()).toEqual({});
  });

  it("알 수 없는 키는 무시한다", () => {
    writeFileSync(
      join(dir, STORE),
      JSON.stringify({ KMA_AUTH_KEY: "abc", SOMETHING_ELSE: "nope" }),
      "utf8",
    );
    const store = readStore() as Record<string, string>;
    expect(store.KMA_AUTH_KEY).toBe("abc");
    expect(store.SOMETHING_ELSE).toBeUndefined();
  });

  it("저장 파일에 비밀값 외의 구조를 남기지 않는다(사람이 읽을 수 있는 JSON)", () => {
    writeStore({ KMA_AUTH_KEY: "abc" });
    const raw = readFileSync(join(dir, STORE), "utf8");
    expect(JSON.parse(raw)).toEqual({ KMA_AUTH_KEY: "abc" });
  });
});

describe("resolveKey — 저장소가 환경변수보다 우선", () => {
  it("저장소에 있으면 저장소 값", () => {
    process.env.KMA_AUTH_KEY = "from-env";
    writeStore({ KMA_AUTH_KEY: "from-store" });
    expect(resolveKey("KMA_AUTH_KEY")).toBe("from-store");
  });

  it("저장소에 없으면 환경변수로 폴백", () => {
    process.env.KMA_AUTH_KEY = "from-env";
    expect(resolveKey("KMA_AUTH_KEY")).toBe("from-env");
  });

  it("둘 다 없으면 null", () => {
    expect(resolveKey("KMA_AUTH_KEY")).toBeNull();
  });

  it("빈 환경변수는 없는 것으로 본다", () => {
    process.env.KMA_AUTH_KEY = "   ";
    expect(resolveKey("KMA_AUTH_KEY")).toBeNull();
  });

  it("지도 키는 NEXT_PUBLIC_ 이름으로 폴백한다", () => {
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY = "env-map-key";
    expect(resolveKey("GOOGLE_MAPS_BROWSER_KEY")).toBe("env-map-key");
  });
});

describe("keyStatuses — 화면에 내보내는 상태", () => {
  it("비밀키는 원문을 내보내지 않는다", () => {
    writeStore({ KMA_AUTH_KEY: "super-secret-value-1234" });
    const kma = keyStatuses().find((s) => s.id === "KMA_AUTH_KEY");
    expect(kma?.preview).not.toContain("secret");
    expect(kma?.preview).toContain("•");
    expect(kma?.source).toBe("store");
  });

  it("공개 키는 원문을 그대로 보여준다(어차피 브라우저에 노출되는 값)", () => {
    writeStore({ GOOGLE_MAPS_MAP_ID: "b9ddcc112233" });
    const mapId = keyStatuses().find((s) => s.id === "GOOGLE_MAPS_MAP_ID");
    expect(mapId?.preview).toBe("b9ddcc112233");
  });

  it("출처를 store / env / none 으로 구분한다", () => {
    process.env.GOOGLE_PLACES_API_KEY = "env-places";
    writeStore({ KMA_AUTH_KEY: "stored" });
    const byId = Object.fromEntries(keyStatuses().map((s) => [s.id, s]));
    expect(byId.KMA_AUTH_KEY.source).toBe("store");
    expect(byId.GOOGLE_PLACES_API_KEY.source).toBe("env");
    expect(byId.GOOGLE_MAPS_MAP_ID.source).toBe("none");
  });

  it("값이 없으면 미리보기는 빈 문자열", () => {
    const byId = Object.fromEntries(keyStatuses().map((s) => [s.id, s]));
    expect(byId.KMA_AUTH_KEY.preview).toBe("");
    expect(byId.KMA_AUTH_KEY.length).toBe(0);
  });
});

describe("placesApiKey — 기존 serverEnv() 와 같은 throw 의미", () => {
  it("없으면 throw 한다(호출부의 try/catch 폴백이 동작하도록)", () => {
    expect(() => placesApiKey()).toThrow();
  });

  it("저장소 값이 있으면 그것을 돌려준다", () => {
    writeStore({ GOOGLE_PLACES_API_KEY: "server-key" });
    expect(placesApiKey()).toBe("server-key");
  });
});

describe("isSettingsEnabled", () => {
  it("테스트/개발 환경에서는 열려 있다", () => {
    expect(isSettingsEnabled()).toBe(true);
  });
});
