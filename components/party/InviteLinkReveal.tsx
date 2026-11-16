"use client";

// [여행루트] 방금 만든 초대 링크 — **한 번만 보이는 칸**. (V5-b)
//
// 왜 따로 떼어냈나: 이 칸의 규칙이 다른 데와 다르다. 목록 항목은 언제든 다시 볼 수 있는데
//   이건 닫으면 끝이다. 그 차이를 파일 경계로 드러내 둔다 —
//   "복사 버튼 하나 더 있는 줄"로 섞어 두면 누군가 목록 안으로 합치려 한다.
//
// 🔒 주소는 서버가 아니라 **브라우저가 자기 origin 으로** 조립한다(라우트 주석 ③).
import { Link2 } from "lucide-react";
import { useEffect, useState } from "react";
import { inviteUrl } from "@/modules/party/invite";

export interface InviteLinkRevealProps {
  token: string;
  /** 이 링크로 들어오면 받게 될 권한 이름 — 복사해 보내기 전에 한 번 더 확인시킨다. */
  roleLabel: string;
  onDismiss: () => void;
}

export default function InviteLinkReveal({
  token,
  roleLabel,
  onDismiss,
}: InviteLinkRevealProps) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  // location 은 브라우저에만 있다 — 그려진 뒤에 읽는다(서버 렌더와 어긋나지 않게).
  useEffect(() => {
    setUrl(inviteUrl(window.location.origin, token));
  }, [token]);

  // 토큰이 바뀌면(재발급) 복사 표시를 되돌린다. 안 되돌리면 새 링크를
  //   복사하지도 않았는데 "복사됨"이 떠 있어 이전 링크를 보내게 된다.
  useEffect(() => setCopied(false), [token]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // 클립보드가 막힌 환경(권한 거부·비보안 출처)에서는 주소를 보여주는 것으로 대신한다.
      // 아래 입력칸이 항상 전체 주소를 들고 있으므로 손으로 복사할 수 있다.
      setCopied(false);
    }
  }

  return (
    <section className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 p-4">
      <h3 className="text-sm font-bold text-brand-700">
        <Link2 aria-hidden size={14} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />링크가 만들어졌어요 — {roleLabel}
      </h3>
      <p className="mt-1 text-xs text-brand-700/80">
        이 주소는 <strong>지금만 보여요.</strong> 창을 닫으면 다시 볼 수 없어요
        (저장된 건 주소가 아니라 지문뿐입니다). 잃어버렸으면 목록에서 재발급하세요.
      </p>

      {/* readOnly input 으로 둔 이유: 길어도 스크롤되고, 길게 눌러 전체 선택이 된다.
          <p> 로 두면 줄바꿈된 주소를 손으로 긁다가 끝이 잘린다. */}
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        aria-label="초대 링크 주소"
        className="mt-3 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2.5 text-xs text-ink"
      />

      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={copy}
          disabled={!url}
          className="flex-1 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper transition hover:bg-brand-600 disabled:opacity-50"
        >
          {copied ? "복사됐어요" : "주소 복사"}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-xl border border-brand-200 bg-surface px-4 py-2.5 text-sm font-medium text-brand-700"
        >
          확인
        </button>
      </div>
    </section>
  );
}
