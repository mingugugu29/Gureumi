// [설정] 앱 진입 관문 — 키가 없으면 설정 화면을 먼저 띄운다. (S2)
//
// 왜 필요한가: 키가 없어도 앱이 그냥 열리면 "지도가 왜 안 뜨지?"로 시간을 버린다.
//   실행하자마자 무엇이 비었는지 보여주고, 그 자리에서 넣게 하는 편이 빠르다.
//
// 🔒 배포 환경에서는 **절대 작동하지 않는다.** 설정 화면 자체가 개발 전용이므로,
//    배포본에서 관문이 떴다가는 앱이 영영 안 열린다.
import { SKIP_COOKIE, type KeyId } from "./keySpec";
import { isSettingsEnabled, resolveKey } from "./keyStore";

/** 없으면 앱의 핵심(지도)이 아예 동작하지 않는 키. */
export const REQUIRED_KEYS: readonly KeyId[] = ["GOOGLE_MAPS_BROWSER_KEY"];

/**
 * 없어도 앱은 열리지만 기능이 빠지는 키.
 * Map ID는 없으면 데모 스타일로 폴백되므로 여기 넣지 않는다(채근할 이유가 없다).
 */
export const RECOMMENDED_KEYS: readonly KeyId[] = [
  "GOOGLE_PLACES_API_KEY",
  "KMA_AUTH_KEY",
];

// 쿠키 이름은 클라이언트도 써야 하므로 keySpec 에 있다. 서버 쪽 호출부 편의를 위해 재공개.
export { SKIP_COOKIE };

export interface SetupState {
  missingRequired: KeyId[];
  missingRecommended: KeyId[];
  /** 비어 있는 키가 하나라도 있는가. */
  incomplete: boolean;
  /** 앱 대신 설정 화면을 보여줘야 하는가. */
  blocked: boolean;
}

/**
 * 지금 키 상태로 관문을 열지 말지 판단한다.
 * @param skipped 사용자가 "지금은 건너뛰기"를 눌렀는가(쿠키).
 */
export function setupState(skipped: boolean): SetupState {
  const missingRequired = REQUIRED_KEYS.filter((id) => !resolveKey(id));
  const missingRecommended = RECOMMENDED_KEYS.filter((id) => !resolveKey(id));
  const incomplete = missingRequired.length > 0 || missingRecommended.length > 0;

  return {
    missingRequired,
    missingRecommended,
    incomplete,
    // 배포본에서는 관문을 절대 세우지 않는다.
    blocked: isSettingsEnabled() && incomplete && !skipped,
  };
}
