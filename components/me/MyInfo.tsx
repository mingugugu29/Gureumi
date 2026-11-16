"use client";

// [내 정보] 닉네임 · 화면 테마 · 바로가기. (2026-11-16 오너: "내 정보 설정은 있어야")
//
// 로그인이 없으므로(오너 결정: 닉네임만) 값은 이 기기에 둔다 — 화면에도 그렇게 적는다.
// 테마 설정이 여기로 왔다(예전엔 오른쪽 위에 떠 있는 버튼 — "거슬린다").
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, FolderHeart, KeyRound, Palette, UserRound } from "lucide-react";
import AppHeader from "@/components/shell/AppHeader";
import PageShell from "@/components/shell/PageShell";
import ThemePicker from "@/components/settings/ThemePicker";
import { checkNickname, NICKNAME_MAX } from "@/modules/party/identity";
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

  function save() {
    const v = saveNickname(localStorage, nickname);
    setNickname(v);
    setStored(v);
    setSavedAt(Date.now());
  }

  return (
    <PageShell header={<AppHeader title="내 정보" back={{ href: "/", label: "홈으로" }} hideProfile />}>
      <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-5 lg:pt-10">
        <h1 className="hidden text-3xl font-bold tracking-tightish text-ink lg:block">내 정보</h1>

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
              className="glass-card min-w-0 flex-1 px-4 py-2.5 text-sm text-ink outline-none placeholder:text-muted-soft"
            />
            <button type="button" onClick={save} disabled={!dirty} className="btn-solid shrink-0 px-4 py-2.5 text-sm">
              저장
            </button>
          </div>
          <p role="status" className="mt-1.5 text-xs text-muted">
            {savedAt && !dirty ? "저장했어요" : check?.problem ?? `${NICKNAME_MAX}자까지`}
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

        {/* 바로가기 */}
        <nav className="glass-card mt-3 divide-y divide-line/60 overflow-hidden" aria-label="바로가기">
          <ShortcutLink href="/trips" icon={<FolderHeart aria-hidden size={18} strokeWidth={1.5} />} label="내 여행" />
          {showKeySettings && (
            <ShortcutLink href="/settings" icon={<KeyRound aria-hidden size={18} strokeWidth={1.5} />} label="API 키 설정 (개발용)" />
          )}
        </nav>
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
