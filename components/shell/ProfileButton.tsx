"use client";

// [셸] 내 정보로 가는 동그란 버튼 — 헤더 오른쪽에 둔다(떠 있는 버튼 대신, 2026-11-16 오너: "떠 있는 게 거슬려").
import Link from "next/link";
import { UserRound } from "lucide-react";
import { markDirection } from "@/modules/shell/navDirection";

export default function ProfileButton({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/me"
      onClick={() => markDirection("forward")}
      aria-label="내 정보"
      className={`btn-glass h-10 w-10 shrink-0 text-ink-soft ${className}`}
    >
      <UserRound aria-hidden size={18} strokeWidth={1.75} />
    </Link>
  );
}
