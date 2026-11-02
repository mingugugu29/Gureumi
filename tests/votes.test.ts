// [여행루트] 투표 — 누가 눌렀는지 계산. (V5-c)
//
// 고정해 두려는 것:
//   ① 한 사람이 두 번 들어가지 않는다(스키마의 stop_votes_once)
//   ② 내 이름 자리에는 늘 "나"가 오고, 늘 맨 앞이다
//   ③ 이름을 못 붙인 표를 **조용히 버리지 않는다** — 수로 남긴다
import { describe, expect, it } from "vitest";
import {
  addedByMember,
  hasVoted,
  SELF_LABEL,
  stopVoterText,
  toggleVote,
  voteCount,
  voterSummary,
  voterSummaryText,
  votesByMember,
} from "@/modules/party/votes";
import { toVoterKey } from "@/modules/party/identity";
import type { ActorRef, TripMember } from "@/types";
import { makeStop } from "./helpers";

const me: ActorRef = { kind: "guest", id: "g_me" };
const friend: ActorRef = { kind: "guest", id: "g_friend" };
const third: ActorRef = { kind: "guest", id: "g_third" };

function member(actor: ActorRef, displayName: string): TripMember {
  return {
    id: `mem_${displayName}`,
    tripId: "trip_demo",
    displayName,
    actor,
    role: "editor",
    joinedAt: "2026-11-01T00:00:00.000Z",
  };
}

const MEMBERS = [member(me, "지민"), member(friend, "민영"), member(third, "현우")];

describe("voteCount / hasVoted", () => {
  it("표 수는 목록 길이다", () => {
    expect(voteCount([])).toBe(0);
    expect(voteCount([toVoterKey(me), toVoterKey(friend)])).toBe(2);
  });

  it("내가 눌렀는지는 내 키가 들어 있는지로 본다", () => {
    expect(hasVoted([toVoterKey(me)], me)).toBe(true);
    expect(hasVoted([toVoterKey(friend)], me)).toBe(false);
  });

  it("신원이 없으면(참여 전) 어떤 표도 내 것이 아니다", () => {
    expect(hasVoted([toVoterKey(me)], null)).toBe(false);
  });

  it("같은 id 라도 user/guest 가 다르면 다른 사람이다", () => {
    expect(hasVoted([toVoterKey({ kind: "user", id: "g_me" })], me)).toBe(false);
  });
});

describe("toggleVote", () => {
  it("없으면 넣고 있으면 뺀다", () => {
    const once = toggleVote([], me);
    expect(once).toEqual([toVoterKey(me)]);
    expect(toggleVote(once, me)).toEqual([]);
  });

  it("남의 표는 건드리지 않는다", () => {
    const voters = [toVoterKey(friend)];
    expect(toggleVote(voters, me)).toEqual([toVoterKey(friend), toVoterKey(me)]);
  });

  it("두 번 눌러도 내 표가 두 줄이 되지 않는다 (stop_votes_once)", () => {
    let voters = toggleVote([], me);
    voters = toggleVote(voters, me);
    voters = toggleVote(voters, me);
    expect(voters.filter((v) => v === toVoterKey(me))).toHaveLength(1);
  });

  it("원본 배열을 고치지 않는다 — 고치면 React 가 다시 그리지 않는다", () => {
    const voters = [toVoterKey(friend)];
    const next = toggleVote(voters, me);
    expect(voters).toEqual([toVoterKey(friend)]);
    expect(next).not.toBe(voters);
  });

  it("신원이 없으면 아무 일도 없다 (던지지 않는다)", () => {
    expect(toggleVote([toVoterKey(friend)], null)).toEqual([toVoterKey(friend)]);
  });
});

describe("voterSummary", () => {
  it("내 표는 이름이 '나'이고 맨 앞으로 온다", () => {
    const s = voterSummary([toVoterKey(friend), toVoterKey(me)], MEMBERS, me);
    expect(s.names).toEqual([SELF_LABEL, "민영"]);
    expect(s.moreCount).toBe(0);
  });

  it("내 표가 없으면 누른 순서를 지킨다", () => {
    const s = voterSummary([toVoterKey(third), toVoterKey(friend)], MEMBERS, me);
    expect(s.names).toEqual(["현우", "민영"]);
  });

  it("자리를 넘는 사람은 수로 넘긴다", () => {
    const s = voterSummary(
      [toVoterKey(me), toVoterKey(friend), toVoterKey(third)],
      MEMBERS,
      me,
    );
    expect(s.names).toEqual([SELF_LABEL, "민영"]);
    expect(s.moreCount).toBe(1);
  });

  it("이름을 못 붙인 표도 버리지 않고 센다 (나간 사람·목록 로딩 전)", () => {
    const s = voterSummary(
      [toVoterKey(me), "g:g_gone", "g:g_gone2"],
      MEMBERS,
      me,
    );
    expect(s.names).toEqual([SELF_LABEL]);
    expect(s.moreCount).toBe(2);
  });

  it("일행 목록이 비어 있어도 표 수는 그대로 보인다", () => {
    const s = voterSummary([toVoterKey(friend), toVoterKey(third)], [], me);
    expect(s.names).toEqual([]);
    expect(s.moreCount).toBe(2);
  });
});

describe("voterSummaryText", () => {
  it("아무도 안 눌렀으면 null — 그 줄을 안 그린다", () => {
    expect(voterSummaryText({ names: [], moreCount: 0 })).toBeNull();
  });

  it("이름만 있으면 가운뎃점으로 잇는다", () => {
    expect(voterSummaryText({ names: ["나", "민영"], moreCount: 0 })).toBe(
      "나 · 민영",
    );
  });

  it("남은 사람은 '외 N명'", () => {
    expect(voterSummaryText({ names: ["나"], moreCount: 2 })).toBe("나 외 2명");
  });

  it("이름을 하나도 못 붙였으면 수만 말한다", () => {
    expect(voterSummaryText({ names: [], moreCount: 3 })).toBe(
      "3명이 좋아해요",
    );
  });
});

describe("stopVoterText", () => {
  it("방문지 하나를 한 줄로 바꾼다", () => {
    const stop = makeStop("s1", 1000, {
      voters: [toVoterKey(me), toVoterKey(friend)],
    });
    expect(stopVoterText(stop, MEMBERS, me)).toBe("나 · 민영");
  });

  it("표가 없으면 null", () => {
    expect(stopVoterText(makeStop("s2", 2000), MEMBERS, me)).toBeNull();
  });
});

describe("votesByMember / addedByMember", () => {
  const stops = [
    makeStop("s1", 1000, {
      voters: [toVoterKey(me), toVoterKey(friend)],
      addedBy: me,
    }),
    makeStop("s2", 2000, { voters: [toVoterKey(friend)], addedBy: friend }),
    makeStop("s3", 3000, { voters: [], addedBy: me }),
  ];

  it("사람별 투표 수를 센다", () => {
    expect(votesByMember(stops, member(me, "지민"))).toBe(1);
    expect(votesByMember(stops, member(friend, "민영"))).toBe(2);
    expect(votesByMember(stops, member(third, "현우"))).toBe(0);
  });

  it("사람별 담은 수를 센다", () => {
    expect(addedByMember(stops, member(me, "지민"))).toBe(2);
    expect(addedByMember(stops, member(friend, "민영"))).toBe(1);
  });

  it("담은 사람이 비어 있는 방문지(계정 삭제)는 아무에게도 세지 않는다", () => {
    const orphan = [makeStop("s4", 4000, { addedBy: null })];
    expect(addedByMember(orphan, member(me, "지민"))).toBe(0);
  });
});
