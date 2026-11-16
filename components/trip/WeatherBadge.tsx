"use client";

// [날씨] 날짜별 날씨 배지. (W1) — 2026-11-16 이모지 → lucide 라인 아이콘
import {
  CalendarClock,
  Cloud,
  CloudDrizzle,
  CloudRain,
  CloudSnow,
  CloudSun,
  Snowflake,
  Sun,
  Umbrella,
  type LucideIcon,
} from "lucide-react";
import type { DayWeather, WeatherCondition } from "@/types";

export const WEATHER_META: Record<WeatherCondition, { Icon: LucideIcon; labelKo: string }> = {
  clear: { Icon: Sun, labelKo: "맑음" },
  partly: { Icon: CloudSun, labelKo: "구름많음" },
  cloudy: { Icon: Cloud, labelKo: "흐림" },
  rain: { Icon: CloudRain, labelKo: "비" },
  shower: { Icon: CloudDrizzle, labelKo: "소나기" },
  sleet: { Icon: CloudSnow, labelKo: "비/눈" },
  snow: { Icon: Snowflake, labelKo: "눈" },
};

export interface WeatherBadgeProps {
  weather: DayWeather | null | undefined;
  /** 탭 안에 들어가는 작은 형태. */
  compact?: boolean;
}

export default function WeatherBadge({ weather, compact }: WeatherBadgeProps) {
  if (!weather) return null;

  // 예보가 없는 날은 숨기지 않고 솔직히 표시한다(값을 지어내지 않는다)
  if (!weather.available || !weather.condition) {
    if (compact) return null;
    return (
      <span
        className="inline-flex items-center gap-1 text-xs text-muted-soft"
        title="단기예보는 약 3일치만 제공돼요"
      >
        <CalendarClock aria-hidden size={13} strokeWidth={1.5} /> 예보 아직 없음
      </span>
    );
  }

  const { Icon, labelKo } = WEATHER_META[weather.condition];

  if (compact) {
    return (
      <span title={labelKo} aria-label={labelKo} className="inline-flex">
        <Icon aria-hidden size={14} strokeWidth={1.5} />
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <Icon aria-hidden size={14} strokeWidth={1.5} />
      <span className="font-medium text-ink-soft">{labelKo}</span>
      {weather.tempMin != null && weather.tempMax != null && (
        <span className="tabular-nums">
          {weather.tempMin}° / {weather.tempMax}°
        </span>
      )}
      {weather.pop != null && weather.pop >= 30 && (
        <span className="inline-flex items-center gap-0.5 tabular-nums text-brand-700">
          <Umbrella aria-hidden size={12} strokeWidth={1.75} /> {weather.pop}%
        </span>
      )}
    </span>
  );
}
