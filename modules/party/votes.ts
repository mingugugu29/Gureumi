// [여행루트] 투표 — 누가 👍 를 눌렀는가. (V5-c)
//
// 순수함수 — 단위 테스트 대상. 서버 전용 모듈(node:fs 등) 금지(§6-7).
//
// 왜 숫자가 아니라 **사람 목록**인가
//   V3 까지 Stop 은 voteCount(숫자) + votedByMe(불리언) 를 들고 있었다. 화면에
//   "3표"는 그릴 수 있지만 "누가 눌렀는지"는 그릴 수 없다 — 그 정보가 애초에 없다.
//   DB 의 stop_votes 는 원래 사람별로 한 줄(voter_key)이고, 숫자는 그걸 센 결과다.
//   그래서 타입을 DB 모양(voter_key 목록)으로 되돌리고 숫자·내투표여부를 여기서 센다.
//   값이 하나면 어긋날 수 없다 — "4명이라는데 이름은 세 개" 같은 상태가 생기지 않는다.
//
// 기획서 §7-1 과 맞물리는 전제: **투표는 사람당 한 번**이다(스키마의 stop_votes_once).
//   그래서 목록은 집합처럼 다룬다 — 같은 voter_key 가 두 번 들어가지 않는다.
import type { ActorRef, Stop, TripMember } from "@/types";
import { sameActor, toVoterKey } from "./identity";

/** 몇 명이 눌렀나. */
export function voteCount(voters: readonly string[]): number {
  return voters.length;
}

/** 내가 이미 눌렀나. 신원이 없으면(아직 참여 전) 언제나 false. */
export function hasVoted(
  voters: readonly string[],
  me: ActorRef | null,
): boolean {
  if (!me) return false;
  return voters.includes(toVoterKey(me));
}

/**
 * 내 투표를 켜고 끈다. 돌려주는 건 **새 배열**이다 — 원본을 고치면 React 가
 *   같은 참조를 보고 다시 그리지 않는다.
 *
 * 신원이 없으면 아무것도 하지 않고 그대로 돌려준다. 던지지 않는 이유:
 *   투표 버튼은 참여한 사람에게만 눌리므로 여기까지 오는 건 코드 경로가 하나 늘어난
 *   경우(단축키·서버 응답 재적용)뿐이고, 그때 화면이 터지는 것보다 조용히 안 되는 게 낫다.
 */
export function toggleVote(
  voters: readonly string[],
  me: ActorRef | null,
): string[] {
  if (!me) return [...voters];
  const key = toVoterKey(me);
  return voters.includes(key)
    ? voters.filter((v) => v !== key)
    : [...voters, key];
}

// ──────────────────────────────────────────────────────────────
// 표시 — 이름 붙이기
// ──────────────────────────────────────────────────────────────

/** 나를 가리키는 말. 저장된 닉네임 대신 이걸 보여준다. */
export const SELF_LABEL = "나";

export interface VoterSummary {
  /** 앞에 내세울 이름들. 내가 눌렀으면 **언제나 맨 앞**이다. */
  names: string[];
  /** 자리에 못 들어간 사람 + 이름을 못 붙인 사람 수. */
  moreCount: number;
}

/**
 * 투표자 목록 → 보여줄 이름들.
 *
 * 설계 결정 ① **내 이름 자리에 "나"를 넣는다.** 저장된 닉네임("지민")을 그대로 쓰면
 *   내가 누른 건지 동명이인이 누른 건지 화면만 보고는 알 수 없다. 누른 사람 입장에서
 *   가장 먼저 확인하려는 건 "내가 눌렀나"이고, 그 답이 이름 맨 앞에 와야 한다.
 *
 * 설계 결정 ② **이름을 못 붙인 투표는 지우지 않고 수로 남긴다.** 여행에서 나간 사람,
 *   아직 목록을 못 불러온 상태(members 가 빈 배열)가 그렇다. 조용히 빼면 "3표인데
 *   이름이 하나"가 되어 화면이 거짓말을 한다 — 날씨에서 "예보 없으면 지어내지 않는다"와
 *   같은 태도다.
 *
 * @param max 이름으로 적을 최대 인원. 나머지는 moreCount 로 넘긴다.
 */
export function voterSummary(
  voters: readonly string[],
  members: readonly TripMember[],
  me: ActorRef | null,
  max = 2,
): VoterSummary {
  const nameByKey = new Map(
    members.map((m) => [toVoterKey(m.actor), m.displayName] as const),
  );
  const myKey = me ? toVoterKey(me) : null;

  // 내 표를 맨 앞으로. 나머지는 들어온 순서(= 누른 순서)를 지킨다.
  const ordered = myKey && voters.includes(myKey)
    ? [myKey, ...voters.filter((v) => v !== myKey)]
    : [...voters];

  const names: string[] = [];
  let unnamed = 0;
  for (const key of ordered) {
    if (key === myKey) {
      names.push(SELF_LABEL);
      continue;
    }
    const name = nameByKey.get(key);
    if (name) names.push(name);
    else unnamed += 1;
  }

  // 자리에 못 들어간 이름 + 이름을 못 붙인 사람
  const shown = names.slice(0, max);
  return { names: shown, moreCount: names.length - shown.length + unnamed };
}

/**
 * 요약 → 한 줄 문구. 아무도 안 눌렀으면 null(그 줄을 아예 그리지 않는다).
 *
 * "외 N명"을 쓰는 이유: 이름을 전부 늘어놓으면 폰에서 카드가 두 줄로 벌어진다.
 *   누가 눌렀는지는 보통 한두 명만 봐도 충분하고, 전체는 일행 목록에서 센다.
 */
export function voterSummaryText(summary: VoterSummary): string | null {
  if (summary.names.length === 0) {
    return summary.moreCount > 0 ? `${summary.moreCount}명이 좋아해요` : null;
  }
  const head = summary.names.join(" · ");
  return summary.moreCount > 0 ? `${head} 외 ${summary.moreCount}명` : head;
}

/** 방문지 하나의 투표자 한 줄. StopList 가 쓰는 입구다. */
export function stopVoterText(
  stop: Pick<Stop, "voters">,
  members: readonly TripMember[],
  me: ActorRef | null,
): string | null {
  return voterSummaryText(voterSummary(stop.voters, members, me));
}

// ──────────────────────────────────────────────────────────────
// 일행 목록 쪽 집계
// ──────────────────────────────────────────────────────────────

/**
 * 이 사람이 이 여행에서 👍 를 몇 번 눌렀나 — 일행 목록에 "3곳 투표" 로 보여준다.
 *
 * 왜 보여주나: 일행 목록이 이름만 나열되면 "들어와서 아무것도 안 한 사람"과
 *   "같이 짜고 있는 사람"이 구분되지 않는다. 주최자가 누구를 기다려야 할지 알려 준다.
 */
export function votesByMember(
  stops: readonly Pick<Stop, "voters">[],
  member: Pick<TripMember, "actor">,
): number {
  const key = toVoterKey(member.actor);
  return stops.reduce((n, s) => n + (s.voters.includes(key) ? 1 : 0), 0);
}

/** 이 사람이 담은 방문지 수 — 위와 같은 이유로 일행 목록에 쓴다. */
export function addedByMember(
  stops: readonly Pick<Stop, "addedBy">[],
  member: Pick<TripMember, "actor">,
): number {
  return stops.reduce(
    (n, s) => n + (sameActor(s.addedBy, member.actor) ? 1 : 0),
    0,
  );
}
