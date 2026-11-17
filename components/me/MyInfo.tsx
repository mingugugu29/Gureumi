"use client";

// [마이페이지] 내 정보 · 내 여행 · 내가 올린 글 · 이 기기 데이터. (2026-11-16 내 정보 → 2026-11-17 오너: 마이페이지로 키움)
//
// 로그인이 없으므로(오너 결정: 닉네임만) 값은 이 기기에 둔다 — 화면에도 그렇게 적는다.
// 테마 설정이 여기로 왔다(예전엔 오른쪽 위에 떠 있는 버튼 — "거슬린다").
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, HardDrive, KeyRound, Palette, UserRound } from "lucide-react";
import AppHeader from "@/components/shell/AppHeader";
import PageShell from "@/components/shell/PageShell";
import ThemePicker from "@/components/settings/ThemePicker";
import { checkNickname, NICKNAME_MAX } from "@/modules/party/identity";
import { cleanText } from "@/modules/party/text";
import MyTrips from "./MyTrips";
import MyPosts from "./MyPosts";
import { readNickname, saveNickname } from "@/modules/profile/nickname";
import { markDirection } from "@/modules/shell/navDirection";

export default function MyInfo({ showKeySettings }: { showKeySettings: boolean }) {
  const [nickname, setNickname] = useState("");
  const [stored, setStored] = useState("");
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    const v = readNickname(localStorage);
    setNickname(v);
    setStored(v);
  }, []);

  const check = nickname ? checkNickname(nickname) : null;
  const dirty = nickname.trim() !== stored;
  // 12자를 넘으면 조용히 잘라 저장하지 않고 **저장을 막는다**(Codex 지난 검증 — 잘린 이름이 저장되는 걸 몰랐다)
  const tooLong = Array.from(cleanText(nickname)).length > NICKNAME_MAX;

  function save() {
    if (tooLong) return;
    const v = saveNickname(localStorage, nickname);
    setNickname(v);
    setStored(v);
    setSavedAt(Date.now());
  }

  return (
    <PageShell header={<AppHeader title="마이페이지" back={{ href: "/", label: "홈으로" }} hideProfile />}>
      <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-5 lg:pt-10">
        <h1 className="hidden text-3xl font-bold tracking-tightish text-ink lg:block">마이페이지</h1>

        {/* 닉네임 */}
        <section className="glass-card mt-4 p-5 lg:mt-6" aria-labelledby="me-nickname">
          <h2 id="me-nickname" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <UserRound aria-hidden size={16} strokeWidth={1.75} /> 닉네임
          </h2>
          <p className="mt-1 text-xs text-muted">일행으로 참여할 때와 커뮤니티에 올릴 때 미리 채워져요. 이 기기에만 저장돼요.</p>
          <div className="mt-3 flex gap-2">
            <input
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                setSavedAt(null);
              }}
              maxLength={NICKNAME_MAX * 2}
              placeholder="예: 느린여행자"
              autoComplete="nickname"
              aria-label="닉네임"
              aria-invalid={tooLong || undefined}
              className="glass-card min-w-0 flex-1 px-4 py-2.5 text-sm text-ink outline-none placeholder:text-muted-soft"
            />
            <button type="button" onClick={save} disabled={!dirty || tooLong} className="btn-solid shrink-0 px-4 py-2.5 text-sm">
              저장
            </button>
          </div>
          <p role="status" className={`mt-1.5 text-xs ${tooLong ? "text-status-down" : "text-muted"}`}>
            {tooLong
              ? `${NICKNAME_MAX}자까지만 쓸 수 있어요 — 줄여 주세요`
              : savedAt && !dirty
                ? "저장했어요"
                : check?.problem ?? `${NICKNAME_MAX}자까지`}
          </p>
        </section>

        {/* 화면 */}
        <section className="glass-card mt-3 p-5" aria-labelledby="me-theme">
          <h2 id="me-theme" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Palette aria-hidden size={16} strokeWidth={1.75} /> 화면 테마
          </h2>
          <p className="mb-3 mt-1 text-xs text-muted">자동은 시간에 따라 낮엔 밝게, 밤엔 어둡게 바뀌어요.</p>
          <ThemePicker />
        </section>

        <MyTrips />
        <MyPosts />

        {/* 이 기기 데이터 안내 — 로그인이 없어서 무엇이 어디에 있는지 분명히 적는다 */}
        <section className="glass-card mt-3 p-5" aria-labelledby="me-device">
          <h2 id="me-device" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <HardDrive aria-hidden size={16} strokeWidth={1.75} /> 이 기기에 저장되는 것
          </h2>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted">
            <li>· 닉네임·테마, 내 여행, 여행 기록은 <strong className="font-medium text-ink-soft">이 폰(브라우저)에만</strong> 있어요.</li>
            <li>· 브라우저 데이터를 지우거나 다른 기기에서 열면 보이지 않아요.</li>
            <li>· 일행과 공유한 여행과 커뮤니티 글은 서버에 있어요. 내 글을 관리하는 것도 이 기기에서만 돼요.</li>
            <li>· 나중에 로그인이 생기면 이 기기의 여행과 글을 계정으로 옮길 수 있게 할 거예요.</li>
          </ul>
        </section>

        {showKeySettings && (
          <nav className="glass-card mt-3 divide-y divide-line/60 overflow-hidden" aria-label="바로가기">
            <ShortcutLink href="/settings" icon={<KeyRound aria-hidden size={18} strokeWidth={1.5} />} label="API 키 설정 (개발용)" />
          </nav>
        )}
      </div>
    </PageShell>
  );
}

function ShortcutLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      href={href}
      onClick={() => markDirection("forward")}
      className="flex items-center gap-3 px-5 py-3.5 text-sm text-ink transition hover:bg-paper-soft"
    >
      <span className="text-ink-soft">{icon}</span>
      <span className="flex-1">{label}</span>
      <ChevronRight aria-hidden size={16} strokeWidth={1.5} className="text-muted-soft" />
    </Link>
  );
}
