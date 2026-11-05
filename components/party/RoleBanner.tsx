// [여행루트] 지금 어떤 권한으로 보고 있는지 알려주는 띠. (V5-a)
//
// 왜 필요한가: 게스트가 "삭제 버튼이 왜 없지?"라고 헷갈리지 않게, 못 하는 이유를
//   화면이 먼저 말해 준다. 버튼을 조용히 숨기기만 하면 고장으로 오해한다.
//
// 서버 컴포넌트다(상호작용 없음) — "use client" 를 붙이지 않는다.
import Link from "next/link";
import type { TripRole } from "@/types";
import { ROLE_DESCRIPTION, ROLE_LABEL } from "@/modules/party/permissions";

/**
 * 목업 전용 권한 미리보기 링크의 재료.
 *
 * ⚠️ 함수가 아니라 **평범한 값**이어야 한다. 서버 컴포넌트(page.tsx)에서 클라이언트
 *   컴포넌트로 함수를 넘기면 Next.js가 런타임 에러를 낸다
 *   ("Functions cannot be passed directly to Client Components").
 *   그래서 href 를 만들어 주는 함수 대신 경로·쿼리 문자열만 받아 여기서 조립한다.
 */
export interface RolePreview {
  /** 돌아갈 경로. 예: `/trip/demo` */
  path: string;
  /** `as` 를 뺀 나머지 쿼리 문자열(여행지·날짜 등). 없으면 빈 문자열. */
  query: string;
}

export interface RoleBannerProps {
  role: TripRole;
  /** 표시할 내 이름(게스트 닉네임). 없으면 권한만 보여준다. */
  displayName?: string;
  /**
   * 목업 전용 권한 미리보기. 실제 여행(/trip/[id])에서는 넘기지 않는다.
   * 권한은 서버가 정하는 것이지 주소창으로 바꾸는 게 아니기 때문이다.
   */
  preview?: RolePreview;
}

const PREVIEW_ROLES: TripRole[] = ["owner", "editor", "viewer"];

/** 권한별 띠 색 — 주최자는 강조하지 않고, 제한이 있는 쪽을 눈에 띄게 한다. */
const TONE: Record<TripRole, string> = {
  owner: "border-line bg-paper-soft text-muted",
  editor: "border-brand-200 bg-brand-50 text-brand-700",
  viewer: "border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-400/15 text-amber-800 dark:text-amber-300",
};

export default function RoleBanner({
  role,
  displayName,
  preview,
}: RoleBannerProps) {
  /** `/trip/demo?title=…&as=viewer` — 기존 쿼리는 지키고 as 만 갈아끼운다. */
  function previewHref(next: TripRole): string {
    const query = preview?.query ? `${preview.query}&` : "";
    return `${preview?.path ?? ""}?${query}as=${next}`;
  }

  return (
    <div
      className={[
        "mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 text-xs",
        TONE[role],
      ].join(" ")}
    >
      <span className="font-semibold">
        {displayName ? `${displayName} · ` : ""}
        {ROLE_LABEL[role]}
      </span>
      <span className="opacity-80">{ROLE_DESCRIPTION[role]}</span>

      {preview && (
        // 폰에서는 제 줄을 갖고 왼쪽 정렬(ml-auto 를 쓰면 한 글자씩 오른쪽에 매달린다).
        //   넓은 화면에서만 오른쪽 끝으로 민다.
        <span className="flex w-full flex-wrap items-center gap-1 sm:ml-auto sm:w-auto">
          <span className="text-muted-soft">미리보기:</span>
          {PREVIEW_ROLES.map((r) => (
            <Link
              key={r}
              href={previewHref(r)}
              aria-current={r === role ? "true" : undefined}
              className={[
                "rounded-full border px-2 py-0.5 transition",
                r === role
                  ? "border-ink bg-ink text-paper"
                  : "border-line bg-surface text-muted hover:border-brand-300 hover:text-brand-700",
              ].join(" ")}
            >
              {ROLE_LABEL[r]}
            </Link>
          ))}
        </span>
      )}
    </div>
  );
}
