"use client";

// [셸] 갤럭시 S25 울트라 목업 안에서 앱 화면을 넘겨보는 미리보기. (V5-모바일 흐름)
//
// 왜 앱 안의 화면으로 만들었나: 스크린샷을 모아 붙인 HTML은 만든 순간부터 낡는다.
//   이 화면은 **진짜 앱을 그대로** 품고 있어서, 화면을 고치면 목업도 같이 바뀐다.
//   프레임 안에서 "다음 → 일정표 만들기"를 눌러 실제로 넘어가는 것도 볼 수 있다.
//
// 왜 iframe 인가: 폰 폭(412px)을 창 크기와 상관없이 만들어야 한다. 데스크톱 창에서
//   CSS 로만 좁히면 미디어쿼리는 **창** 폭을 보기 때문에 데스크톱 레이아웃이 그려진다.
//   iframe 은 자기 폭이 곧 뷰포트라 폰에서 보는 것과 같은 화면이 나온다.
import { useCallback, useEffect, useRef, useState } from "react";
import { markDirection } from "@/modules/shell/navDirection";

/**
 * 갤럭시 S25 울트라 — 6.9인치, 물리 해상도 1440×3120(DPR 3.5).
 * 웹이 보는 건 물리 픽셀이 아니라 **CSS 뷰포트**라 412×915 다.
 */
const SCREEN_W = 412;
const SCREEN_H = 915;
/** 베젤 두께. S25 울트라는 테두리가 얇고 모서리가 각진 편이다. */
const BEZEL = 11;

export interface PhoneScreen {
  id: string;
  label: string;
  path: string;
  /** 목록 아래에 붙는 한 줄 설명. */
  note?: string;
}

/** 100% 가 기본. 더 키워 보거나, 창에 맞춰 줄일 수 있다. */
type ZoomChoice = "fit" | 1 | 1.25 | 1.5;

const ZOOMS: { value: ZoomChoice; label: string }[] = [
  { value: "fit", label: "창에 맞추기" },
  { value: 1, label: "100%" },
  { value: 1.25, label: "125%" },
  { value: 1.5, label: "150%" },
];

/** 주소에 박힌 퍼센트 인코딩을 사람이 읽을 수 있게 되돌린다. 못 풀면 원문 그대로. */
function readablePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

export interface PhoneFrameProps {
  screens: PhoneScreen[];
}

export default function PhoneFrame({ screens }: PhoneFrameProps) {
  const [index, setIndex] = useState(0);
  /** 프레임 안에서 직접 이동한 주소 — 목록과 실제 화면이 어긋나면 이걸 보여준다. */
  const [innerPath, setInnerPath] = useState<string | null>(null);
  /**
   * 배율. 기본은 **100%(실제 크기)** — 폰에서 보는 것과 같은 크기로 보이는 게 먼저다.
   * 창이 낮아 세로가 잘리면 "창에 맞추기"로 줄일 수 있다.
   */
  const [zoom, setZoom] = useState<ZoomChoice>(1);
  /** 창 높이에 꽉 맞는 배율 — "창에 맞추기"를 골랐을 때 쓴다. */
  const [fitScale, setFitScale] = useState(1);
  const frameRef = useRef<HTMLIFrameElement>(null);
  /** 폰이 놓이는 자리 — "창에 맞추기"가 쓸 수 있는 높이를 여기서 잰다. */
  const slotRef = useRef<HTMLDivElement>(null);

  const current = screens[index];

  // 창 높이가 바뀌면 "창에 맞추기" 배율을 다시 잰다.
  useEffect(() => {
    function measure() {
      // 위에 깔린 제목의 높이를 **추측하지 않고 직접 잰다.** 숫자로 빼 두면
      //   글이 한 줄 늘어나는 순간 아래가 잘린다(실제로 한 번 잘렸다).
      //   폰 자리의 높이는 배율이 정하므로, 여기서 읽는 top 은 배율에 영향받지 않는다.
      const slot = slotRef.current;
      const top = slot
        ? slot.getBoundingClientRect().top + window.scrollY
        : 0;
      const avail = window.innerHeight - top - 24; // 아래 숨 쉴 자리
      setFitScale(
        Math.min(1, Math.max(0.4, avail / (SCREEN_H + BEZEL * 2))),
      );
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const scale = zoom === "fit" ? fitScale : zoom;

  /**
   * 화면을 바꾼다. 방향을 남겨 두면 **앱이 가진 진짜 전환**이 프레임 안에서 재생된다
   * (같은 출처라 sessionStorage 를 프레임과 나눠 쓴다).
   */
  const go = useCallback(
    (next: number) => {
      if (next < 0 || next >= screens.length) return;
      markDirection(next > index ? "forward" : "back");
      setInnerPath(null);
      setIndex(next);
    },
    [index, screens.length],
  );

  /**
   * 프레임 안에서 스스로 이동했을 때 주소를 따라잡고, 미리보기용 손질을 한다.
   *
   * ⚠️ 첫 화면에서는 `onLoad` 가 **안 올 수 있다**: 서버가 그려 보낸 HTML 안에
   *   iframe 이 이미 들어 있어서, 리액트가 핸들러를 붙이기 전에 로드가 끝나 버린다.
   *   그래서 아래 useEffect 가 한 번 더 직접 부른다.
   */
  const handleLoad = useCallback(() => {
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    try {
      setInnerPath(win.location.pathname + win.location.search);
      // 프레임 안에서 가리는 것은 **우리 앱이 아닌 것**뿐이다.
      //
      // ⚠️ 한때 🔑 API 키 버튼도 같이 가렸다가 되돌렸다. 목업 사진이 깔끔해지긴 했지만,
      //   그 버튼은 설정 화면으로 가는 **유일한 입구**다. 가리는 순간 프레임 안에서는
      //   설정에 갈 길이 사라지고, 그 역할이 프레임 **밖** 칩으로 넘어간다.
      //   모바일 앱의 기능은 앱 화면 안에 있어야 한다 — 밖으로 빼는 건 기능을 없앤 것이다.
      //   Next.js 개발 표시기만 가린다. 그건 우리가 만든 기능이 아니라 프레임워크 장치다.
      const doc = win.document;
      if (!doc.getElementById("phone-preview-style")) {
        const style = doc.createElement("style");
        style.id = "phone-preview-style";
        style.textContent = "nextjs-portal { display: none !important; }";
        doc.head.appendChild(style);
      }
    } catch {
      // 출처가 달라지면(없을 일이지만) 조용히 넘어간다 — 미리보기가 죽을 이유는 없다.
    }
  }, []);

  // 이미 다 그려진 프레임을 따라잡는다(위 주석의 "첫 화면" 문제).
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    if (frame.contentDocument?.readyState === "complete") handleLoad();
  }, [handleLoad, index]);

  /**
   * 프레임 안에서 앱이 **스스로** 이동하면(표지 → 편집기 버튼) `load` 가 오지 않는다 —
   * Next.js 의 클라이언트 라우팅은 문서를 새로 읽지 않기 때문이다.
   * 조작줄에 적힌 주소가 실제와 어긋나면 미리보기를 믿을 수 없으니 가볍게 따라본다.
   */
  useEffect(() => {
    const id = window.setInterval(() => {
      const win = frameRef.current?.contentWindow;
      if (!win) return;
      try {
        const path = win.location.pathname + win.location.search;
        setInnerPath((prev) => (prev === path ? prev : path));
      } catch {
        // 출처가 달라지면 그냥 둔다 — 미리보기가 죽을 이유는 없다.
      }
    }, 400);
    return () => window.clearInterval(id);
  }, []);

  if (!current) return null;

  const shown = innerPath && innerPath !== current.path ? innerPath : null;
  /** 주소 표시 — 퍼센트 인코딩을 풀어 "전주 한옥마을"처럼 읽히게 한다. */
  const shownPath = readablePath(shown ?? current.path);

  return (
    // 넓은 창에서는 조작줄을 폰 **옆**에 세운다. 아래에 띄워 두면 폰 화면의 아랫부분
    //   (표지의 다음 버튼, 우하단 🔑)을 덮어 버린다 — 바깥 도구가 앱 기능을 가리면 안 된다.
    <div className="flex flex-col items-center gap-6 xl:flex-row xl:items-start xl:justify-center xl:gap-10">
      {/* ── 폰 ─────────────────────────────────────────── */}
      <div
        ref={slotRef}
        style={{
          width: (SCREEN_W + BEZEL * 2) * scale,
          height: (SCREEN_H + BEZEL * 2) * scale,
        }}
      >
        <div
          className="relative"
          style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}
        >
          {/* 티타늄 테두리 */}
          <div
            className="relative rounded-[42px] bg-gradient-to-b from-[#6f7276] via-[#3a3c40] to-[#6f7276] p-[3px] shadow-[0_30px_60px_-20px_rgba(26,26,26,0.45)]"
            style={{ width: SCREEN_W + BEZEL * 2, height: SCREEN_H + BEZEL * 2 }}
          >
            <div
              className="relative rounded-[39px] bg-black"
              style={{ padding: BEZEL - 3 }}
            >
              <div
                className="relative overflow-hidden rounded-[30px] bg-white"
                style={{ width: SCREEN_W, height: SCREEN_H }}
              >
                <iframe
                  ref={frameRef}
                  // key 를 주소로 묶어 둔다 — 같은 주소로 되돌아와도 새로 그려진다.
                  key={current.path}
                  src={current.path}
                  title={`${current.label} 미리보기`}
                  onLoad={handleLoad}
                  width={SCREEN_W}
                  height={SCREEN_H}
                  className="block border-0"
                />
                {/* 펀치홀 카메라 — 화면 위에 떠 있고 누를 수는 없다 */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute left-1/2 top-[10px] h-[11px] w-[11px] -translate-x-1/2 rounded-full bg-black/90 ring-1 ring-white/10"
                />
              </div>
            </div>

            {/* 오른쪽 측면 버튼(음량·전원) */}
            <span
              aria-hidden
              className="absolute -right-[2px] top-[188px] h-[62px] w-[3px] rounded-l bg-[#2e3034]"
            />
            <span
              aria-hidden
              className="absolute -right-[2px] top-[266px] h-[44px] w-[3px] rounded-l bg-[#2e3034]"
            />
          </div>
        </div>
      </div>

      {/* ── 조작줄 ───────────────────────────────────────
          **폰을 덮지 않는다.** 넓은 창에서는 옆에 붙어 따라오고(sticky),
          좁은 창에서는 폰 아래에 그냥 놓인다. 여기 버튼들은 전부 **지름길**이다 —
          같은 화면에 폰 안에서도 갈 수 있어야 한다(표지의 다음, 헤더의 ‹, 🔑). */}
      <div className="flex w-full max-w-[560px] flex-col items-center gap-2.5 xl:sticky xl:top-6 xl:w-[300px] xl:max-w-none xl:rounded-2xl xl:border xl:border-line xl:bg-white xl:p-4 xl:shadow-soft">
        <div className="flex w-full items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => go(index - 1)}
            disabled={index === 0}
            className="shrink-0 whitespace-nowrap rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink-soft transition hover:border-brand-300 disabled:opacity-35"
          >
            ← 이전
          </button>

          <p className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-ink xl:text-xs">
            {current.label}
            <span className="ml-2 text-xs font-normal tabular-nums text-muted-soft">
              {index + 1}/{screens.length}
            </span>
          </p>

          <button
            type="button"
            onClick={() => go(index + 1)}
            disabled={index === screens.length - 1}
            className="shrink-0 whitespace-nowrap rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink-soft transition hover:border-brand-300 disabled:opacity-35"
          >
            다음 →
          </button>
        </div>

        <p
          className="w-full truncate text-center text-xs text-muted"
          title={shownPath}
        >
          {shown ? `프레임 안에서 이동함 — ${shownPath}` : shownPath}
        </p>

        <div className="flex flex-wrap justify-center gap-1.5">
          {screens.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => go(i)}
              aria-current={i === index}
              className={[
                "rounded-full border px-3 py-1.5 text-xs transition",
                i === index
                  ? "border-ink bg-ink text-white"
                  : "border-line bg-white text-muted hover:border-brand-300",
              ].join(" ")}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-muted-soft">배율</span>
          {ZOOMS.map((z) => (
            <button
              key={String(z.value)}
              type="button"
              onClick={() => setZoom(z.value)}
              aria-pressed={zoom === z.value}
              className={[
                "rounded-full border px-2.5 py-1 text-[11px] transition",
                zoom === z.value
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-line bg-white text-muted hover:border-brand-300",
              ].join(" ")}
            >
              {z.label}
            </button>
          ))}
        </div>

        {current.note && (
          <p className="text-center text-xs leading-relaxed text-muted">
            {current.note}
          </p>
        )}
      </div>
    </div>
  );
}
