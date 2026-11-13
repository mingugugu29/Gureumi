import { describe, expect, it } from "vitest";
import {
  INVITABLE_ROLES,
  ROLE_DESCRIPTION,
  ROLE_LABEL,
  can,
  denialReason,
  isInvitableRole,
  isTripRole,
  type TripAction,
} from "@/modules/party/permissions";
import type { TripRole } from "@/types";

const ALL_ACTIONS: TripAction[] = [
  "stop:add",
  "stop:vote",
  "stop:reorder",
  "stop:note",
  "stop:delete",
  "trip:dates",
  "trip:delete",
  "invite:manage",
  "member:manage",
  "comment:write",
  "comment:moderate",
];

const OWNER_ONLY: TripAction[] = [
  "stop:delete",
  "trip:dates",
  "trip:delete",
  "invite:manage",
  "member:manage",
  "comment:moderate",
];

describe("can", () => {
  it("주최자는 모든 행위를 할 수 있다", () => {
    for (const action of ALL_ACTIONS) {
      expect(can("owner", action), action).toBe(true);
    }
  });

  it("보기 전용은 코멘트만 남길 수 있다", () => {
    for (const action of ALL_ACTIONS) {
      expect(can("viewer", action), action).toBe(action === "comment:write");
    }
  });

  it("편집자는 담기·투표·순서변경·메모만 할 수 있다", () => {
    expect(can("editor", "stop:add")).toBe(true);
    expect(can("editor", "stop:vote")).toBe(true);
    expect(can("editor", "stop:reorder")).toBe(true);
    expect(can("editor", "stop:note")).toBe(true);
  });

  // 기획서 §7-1: 삭제·날짜변경·링크관리는 owner 전용
  it("편집자는 주최자 전용 행위를 할 수 없다", () => {
    for (const action of OWNER_ONLY) {
      expect(can("editor", action), action).toBe(false);
    }
  });

  it("모르는 권한이 들어오면 아무것도 허용하지 않는다(기본 거부)", () => {
    expect(can("admin" as TripRole, "stop:add")).toBe(false);
    expect(can(undefined as unknown as TripRole, "stop:vote")).toBe(false);
  });
});

describe("denialReason", () => {
  it("허용되면 null", () => {
    expect(denialReason("owner", "stop:delete")).toBeNull();
    expect(denialReason("editor", "stop:vote")).toBeNull();
  });

  it("보기 전용에게는 '보기 전용' 이유를 알려준다", () => {
    expect(denialReason("viewer", "stop:add")).toContain("보기 전용");
  });

  it("편집자에게는 '주최자만' 이유를 알려준다", () => {
    const reason = denialReason("editor", "stop:delete");
    expect(reason).toContain("주최자만");
    expect(reason).toContain("장소 삭제");
  });

  it("막히는 모든 조합에 문구가 있다(빈 메시지 없음)", () => {
    for (const role of ["editor", "viewer"] as TripRole[]) {
      for (const action of ALL_ACTIONS) {
        if (can(role, action)) continue;
        expect(denialReason(role, action)?.length, `${role}/${action}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("초대 가능 권한", () => {
  // 스키마 0004 trip_invites_role_valid 와 같은 규칙 — 링크로 오너를 줄 수 없다
  it("초대 링크로는 주최자 권한을 줄 수 없다", () => {
    expect(isInvitableRole("owner")).toBe(false);
    expect(INVITABLE_ROLES).not.toContain("owner");
  });

  it("편집/보기는 초대할 수 있다", () => {
    expect(isInvitableRole("editor")).toBe(true);
    expect(isInvitableRole("viewer")).toBe(true);
  });

  it("엉뚱한 값은 거른다", () => {
    expect(isInvitableRole("")).toBe(false);
    expect(isInvitableRole(null)).toBe(false);
    expect(isInvitableRole("Editor")).toBe(false);
  });
});

describe("isTripRole", () => {
  it("아는 권한만 통과시킨다", () => {
    expect(isTripRole("owner")).toBe(true);
    expect(isTripRole("editor")).toBe(true);
    expect(isTripRole("viewer")).toBe(true);
    expect(isTripRole("guest")).toBe(false);
    expect(isTripRole(undefined)).toBe(false);
  });
});

describe("표시 문구", () => {
  it("세 권한 모두 이름과 설명이 있다", () => {
    for (const role of ["owner", "editor", "viewer"] as TripRole[]) {
      expect(ROLE_LABEL[role]).toBeTruthy();
      expect(ROLE_DESCRIPTION[role]).toBeTruthy();
    }
  });
});
