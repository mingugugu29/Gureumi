"use client";

// [설정] API 키 입력·테스트 화면. (S1)
//
// 설계 의도
//   - 저장은 서버의 .runtime-keys.json 으로 간다(.gitignore 등록됨).
//   - 비밀키는 입력칸에 **되돌려 채우지 않는다.** 서버가 원문을 내려주지 않기 때문.
//     이미 저장돼 있으면 마스킹된 미리보기만 보여주고, 비워두면 기존 값을 유지한다.
//   - "연결 테스트"는 실제로 그 API를 한 번 호출한다. 저장 전 값도 시험할 수 있다.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  KEY_SPECS,
  SKIP_COOKIE,
  specOf,
  type KeyId,
  type KeyStatus,
} from "@/modules/settings/keySpec";
import { resetMapConfigCache } from "@/modules/map/runtimeConfig";
import AppHeader from "@/components/shell/AppHeader";
import PageShell from "@/components/shell/PageShell";

interface TestResult {
  ok: boolean;
  message: string;
  hint?: string;
}

const SOURCE_LABEL: Record<KeyStatus["source"], string> = {
  store: "앱에서 입력됨",
  env: ".env.local",
  none: "없음",
};

export interface KeySettingsProps {
  /** true면 앱 진입 관문으로 쓰인다(앱 대신 이 화면이 떠 있는 상태). */
  setupMode?: boolean;
  /** 관문 모드에서, 서버가 판단한 "없으면 앱이 안 되는" 키들. */
  missingRequired?: KeyId[];
  /** 관문 모드에서, 없어도 열리지만 기능이 빠지는 키들. */
  missingRecommended?: KeyId[];
}

export default function KeySettings({
  setupMode = false,
  missingRequired = [],
  missingRecommended = [],
}: KeySettingsProps) {
  const router = useRouter();
  const [statuses, setStatuses] = useState<Record<KeyId, KeyStatus> | null>(
    null,
  );
  const [drafts, setDrafts] = useState<Partial<Record<KeyId, string>>>({});
  const [busy, setBusy] = useState<KeyId | null>(null);
  const [results, setResults] = useState<Partial<Record<KeyId, TestResult>>>({});
  const [openHelp, setOpenHelp] = useState<KeyId | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** 하단 "저장하고 앱으로" 진행 상태·결과. */
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/settings/keys", { cache: "no-store" });
      if (!res.ok) throw new Error(`상태를 불러오지 못했습니다 (${res.status})`);
      const json = (await res.json()) as { statuses: KeyStatus[] };
      const map = {} as Record<KeyId, KeyStatus>;
      for (const s of json.statuses) map[s.id] = s;
      setStatuses(map);
      setLoadError(null);
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function save(id: KeyId) {
    const value = (drafts[id] ?? "").trim();
    if (value.length === 0) return;
    setBusy(id);
    try {
      const res = await fetch("/api/settings/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: { [id]: value } }),
      });
      if (!res.ok) throw new Error(`저장 실패 (${res.status})`);
      setDrafts((d) => ({ ...d, [id]: "" }));
      // 지도 키가 바뀌었으면 다음 지도 로드가 새 값을 쓰도록 캐시를 비운다.
      resetMapConfigCache();
      await refresh();
      setResults((r) => ({
        ...r,
        [id]: {
          ok: true,
          message: "저장했습니다. 서버를 다시 켤 필요는 없습니다.",
        },
      }));
    } catch (err) {
      setResults((r) => ({
        ...r,
        [id]: { ok: false, message: (err as Error).message },
      }));
    } finally {
      setBusy(null);
    }
  }

  async function clear(id: KeyId) {
    setBusy(id);
    try {
      await fetch("/api/settings/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: { [id]: "" } }),
      });
      resetMapConfigCache();
      await refresh();
      setResults((r) => ({ ...r, [id]: undefined }));
    } finally {
      setBusy(null);
    }
  }

  async function test(id: KeyId) {
    setBusy(id);
    try {
      const value = (drafts[id] ?? "").trim();
      const res = await fetch("/api/settings/keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value.length > 0 ? { id, value } : { id }),
      });
      const json = (await res.json()) as TestResult;
      setResults((r) => ({ ...r, [id]: json }));
    } catch (err) {
      setResults((r) => ({
        ...r,
        [id]: { ok: false, message: (err as Error).message },
      }));
    } finally {
      setBusy(null);
    }
  }

  /** 관문을 통과한 상태로 표시. 만료를 주지 않으면 세션 쿠키 → 브라우저를 닫으면 다시 묻는다. */
  function markPassed() {
    document.cookie = `${SKIP_COOKIE}=1; path=/; SameSite=Lax`;
  }

  /** 앱 화면으로 빠져나간다. 관문이었으면 그 자리에 원래 화면이 나타난다. */
  function leaveToApp() {
    markPassed();
    if (setupMode) router.refresh();
    else router.back();
  }

  /** 관문에서 "지금은 건너뛰기" — 입력한 건 저장하지 않고 그냥 넘어간다. */
  function skipSetup() {
    leaveToApp();
  }

  /**
   * 입력칸에 적힌 것을 **한 번에 모두 저장**하고 앱으로 넘어간다.
   * 키마다 저장을 따로 누르게 하면 "다 넣었는데 왜 안 넘어가지?"가 생긴다.
   */
  async function saveAllAndGo() {
    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const values: Partial<Record<KeyId, string>> = {};
      for (const spec of KEY_SPECS) {
        const v = (drafts[spec.id] ?? "").trim();
        if (v.length > 0) values[spec.id] = v;
      }

      if (Object.keys(values).length > 0) {
        const res = await fetch("/api/settings/keys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ values }),
        });
        if (!res.ok) throw new Error(`저장 실패 (${res.status})`);
        setDrafts({});
        resetMapConfigCache();
      }

      // 저장 결과로 다시 따진다 — 방금 넣은 값이 필수를 채웠을 수 있다.
      const after = await fetch("/api/settings/keys", { cache: "no-store" });
      const json = (await after.json()) as { statuses: KeyStatus[] };
      const byId = Object.fromEntries(json.statuses.map((s) => [s.id, s]));
      setStatuses(byId as Record<KeyId, KeyStatus>);

      const blockers = missingRequired.filter(
        (id) => byId[id]?.source === "none",
      );
      if (setupMode && blockers.length > 0) {
        // 여기서 그냥 들여보내면 빈 지도를 보게 된다. 왜 못 가는지 분명히 말한다.
        setBulkMessage(
          `${blockers.map((id) => specOf(id).label).join(", ")} 가 아직 비어 있어 앱을 열지 않았습니다. 넣거나 "지금은 건너뛰기"를 누르세요.`,
        );
        return;
      }

      leaveToApp();
    } catch (err) {
      setBulkMessage((err as Error).message);
    } finally {
      setBulkBusy(false);
    }
  }

  // 서버가 준 목록은 화면이 뜬 시점의 스냅샷이다.
  // 지금 입력한 값까지 반영하려면 최신 statuses 로 다시 따져야 한다.
  const unresolved = (ids: KeyId[]) =>
    ids.filter((id) => !statuses || statuses[id]?.source === "none");
  const stillMissingRequired = unresolved(missingRequired);
  const stillMissingRecommended = unresolved(missingRecommended);
  const canEnter = stillMissingRequired.length === 0;

  return (
    <PageShell
      header={
        // 관문으로 떠 있을 때는 뒤로 갈 곳이 없다 — 아직 앱에 들어오지도 않았다.
        setupMode ? undefined : (
          <AppHeader
            title="API 키 설정"
            subtitle="개발 환경 전용"
            // 어느 화면에서든 🔑 버튼으로 들어온다 — 돌아갈 곳은 "직전 화면"뿐이다.
            // 주소 대신 이력으로 돌아가고, 아래 "저장 안 하고 닫기"와 같이 관문을 통과 처리한다.
            back={{ label: "앱으로 돌아가기", onLeave: markPassed }}
          />
        )
      }
    >
    <main className="mx-auto w-full max-w-3xl px-5 pb-10 pt-6 lg:pt-10">
      {setupMode ? (
        <header className="mb-8">
          <p className="text-xs font-medium uppercase tracking-wide text-brand-600">
            시작하기 전에
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tightish text-ink">
            API 키를 넣어주세요
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            아래 키가 있어야 지도·장소·날씨가 동작합니다. 넣으면{" "}
            <strong className="text-ink-soft">바로 반영</strong>되고, 서버를
            다시 켤 필요는 없습니다.
          </p>

          <div className="mt-4 space-y-1.5 text-sm">
            {stillMissingRequired.length > 0 && (
              <p className="text-ink-soft">
                <span className="mr-1.5 font-semibold text-red-600">필수</span>
                {stillMissingRequired.map((id) => specOf(id).label).join(", ")}{" "}
                — 없으면 지도가 아예 뜨지 않습니다.
              </p>
            )}
            {stillMissingRecommended.length > 0 && (
              <p className="text-muted">
                <span className="mr-1.5 font-semibold text-amber-600">선택</span>
                {stillMissingRecommended
                  .map((id) => specOf(id).label)
                  .join(", ")}{" "}
                — 나중에 넣어도 됩니다.
              </p>
            )}
            {!stillMissingRequired.length &&
              !stillMissingRecommended.length && (
                <p className="font-medium text-emerald-700 dark:text-emerald-300">
                  ✅ 전부 채워졌습니다. 아래 버튼으로 앱에 들어가세요.
                </p>
              )}
          </div>
        </header>
      ) : (
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tightish text-ink">
            API 키 설정
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            키를 넣으면 <strong className="text-ink-soft">바로 반영</strong>
            됩니다. 서버를 다시 켜지 않아도 됩니다.
          </p>
        </header>
      )}

      <div className="mb-8 rounded-xl border border-line bg-paper-soft px-4 py-3 text-xs leading-relaxed text-muted">
        <p className="font-medium text-ink-soft">
          이 화면은 개발 환경에서만 열립니다.
        </p>
        <p className="mt-1">
          입력한 값은 서버의{" "}
          <code className="rounded bg-surface px-1 py-0.5">
            .runtime-keys.json
          </code>{" "}
          에 저장되며, 이 파일은{" "}
          <code className="rounded bg-surface px-1 py-0.5">.gitignore</code> 에
          등록돼 있어 GitHub에 올라가지 않습니다. 비밀키는 화면에도 가려진
          형태로만 표시됩니다.
        </p>
      </div>

      {loadError && (
        <p className="mb-6 rounded-xl border border-red-200 dark:border-red-400/30 bg-red-50 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {loadError}
        </p>
      )}

      <ul className="space-y-5">
        {KEY_SPECS.map((spec) => {
          const status = statuses?.[spec.id];
          const result = results[spec.id];
          const isBusy = busy === spec.id;
          const draft = drafts[spec.id] ?? "";
          return (
            <li
              key={spec.id}
              className="rounded-2xl border border-line bg-surface p-5 shadow-soft"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">
                  {spec.label}
                </h2>
                <span
                  className={[
                    "rounded-full px-2.5 py-1 text-xs font-medium",
                    status?.source === "none"
                      ? "bg-paper-soft text-muted"
                      : "bg-brand-50 text-brand-700",
                  ].join(" ")}
                >
                  {status ? SOURCE_LABEL[status.source] : "확인 중"}
                </span>
              </div>

              <p className="mt-1 text-xs text-muted">없으면: {spec.purpose}</p>

              {status && status.preview.length > 0 && (
                <p className="mt-2 break-all font-mono text-xs text-muted-soft">
                  현재 값: {status.preview}{" "}
                  <span className="font-sans">({status.length}자)</span>
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <input
                  type={spec.secret ? "password" : "text"}
                  value={draft}
                  onChange={(e) =>
                    setDrafts((d) => ({ ...d, [spec.id]: e.target.value }))
                  }
                  placeholder={
                    status && status.source !== "none"
                      ? "바꿀 때만 입력 (비워두면 기존 값 유지)"
                      : spec.placeholder
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2 font-mono text-sm text-ink outline-none transition focus:border-brand-400 focus:bg-surface"
                />
                {/* 관문에서는 하단의 "저장하고 앱 시작하기" 하나로 모은다
                    — 저장 버튼이 두 종류면 어느 걸 눌러야 넘어가는지 헷갈린다. */}
                {!setupMode && (
                  <button
                    type="button"
                    onClick={() => void save(spec.id)}
                    disabled={isBusy || draft.trim().length === 0}
                    className="rounded-xl bg-ink px-4 py-2 text-sm font-medium text-paper transition disabled:cursor-not-allowed disabled:bg-muted-soft"
                  >
                    저장
                  </button>
                )}
                {spec.testable && (
                  <button
                    type="button"
                    onClick={() => void test(spec.id)}
                    disabled={isBusy}
                    className="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-soft transition hover:border-brand-300 disabled:cursor-not-allowed disabled:text-muted-soft"
                  >
                    {isBusy ? "확인 중…" : "연결 테스트"}
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setOpenHelp((h) => (h === spec.id ? null : spec.id))
                  }
                  className="text-brand-600 underline-offset-2 hover:underline"
                >
                  {openHelp === spec.id ? "발급 방법 접기" : "어디서 발급받나요?"}
                </button>
                {status?.source === "store" && (
                  <button
                    type="button"
                    onClick={() => void clear(spec.id)}
                    disabled={isBusy}
                    className="text-muted underline-offset-2 hover:underline"
                  >
                    앱에 저장된 값 지우기
                  </button>
                )}
              </div>

              {openHelp === spec.id && (
                <p className="mt-3 rounded-xl bg-paper-soft px-4 py-3 text-xs leading-relaxed text-ink-soft">
                  {spec.howTo}
                </p>
              )}

              {result && (
                <p
                  className={[
                    "mt-3 rounded-xl px-4 py-3 text-xs leading-relaxed",
                    result.ok
                      ? "bg-emerald-50 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-300"
                      : "bg-amber-50 dark:bg-amber-400/15 text-amber-900 dark:text-amber-300",
                  ].join(" ")}
                >
                  <span className="font-medium">
                    {result.ok ? "✅ " : "⚠️ "}
                    {result.message}
                  </span>
                  {result.hint && (
                    <span className="mt-1 block">{result.hint}</span>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-8 text-xs leading-relaxed text-muted">
        지도 키는 서버에서 유효성을 확인할 수 없습니다(리퍼러 제한 때문에 서버
        호출이 거부됩니다). 저장한 뒤{" "}
        <a
          href="/trip/demo"
          className="text-brand-600 underline-offset-2 hover:underline"
        >
          /trip/demo
        </a>{" "}
        에서 지도가 뜨는지로 확인하세요.
      </p>

      {bulkMessage && (
        <p className="mt-6 rounded-xl bg-amber-50 dark:bg-amber-400/15 px-4 py-3 text-sm leading-relaxed text-amber-900 dark:text-amber-300">
          ⚠️ {bulkMessage}
        </p>
      )}

      {/* 입력칸을 채운 뒤 누를 곳이 한 군데여야 한다. 키마다 저장을 누르게 하지 않는다. */}
      {/* 아래 여백에 제스처 바 높이를 더한다 — 노치 폰에서 버튼이 홈 바에 깔리지 않게.
          py-4 를 쓰면 `pb-safe` 와 같은 선언을 다투게 되므로 한쪽만 쓴다. */}
      <div className="sticky bottom-0 mt-8 -mx-5 border-t border-line bg-paper/90 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">
            {setupMode && !canEnter
              ? "필수 키가 없으면 지도가 빈 화면으로 보입니다."
              : "언제든 🔑 API 키 버튼으로 다시 열 수 있습니다."}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={skipSetup}
              disabled={bulkBusy}
              className="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-muted transition hover:border-muted-soft disabled:cursor-not-allowed"
            >
              {setupMode ? "지금은 건너뛰기" : "저장 안 하고 닫기"}
            </button>
            <button
              type="button"
              onClick={() => void saveAllAndGo()}
              disabled={bulkBusy}
              className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-muted-soft"
            >
              {bulkBusy
                ? "저장 중…"
                : setupMode
                  ? "저장하고 앱 시작하기"
                  : "저장하고 앱으로"}
            </button>
          </div>
        </div>
      </div>
    </main>
    </PageShell>
  );
}
