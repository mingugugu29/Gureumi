"use client";

// [날씨] 날짜별 날씨 배지. (W1)
import type { DayWeather, WeatherCondition } from "@/types";

export const WEATHER_META: Record<
  WeatherCondition,
  { emoji: string; labelKo: string }
> = {
  clear: { emoji: "☀️", labelKo: "맑음" },
  partly: { emoji: "⛅", labelKo: "구름많음" },
  cloudy: { emoji: "☁️", labelKo: "흐림" },
  rain: { emoji: "🌧️", labelKo: "비" },
  shower: { emoji: "🌦️", labelKo: "소나기" },
  sleet: { emoji: "🌨️", labelKo: "비/눈" },
  snow: { emoji: "❄️", labelKo: "눈" },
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
      <span className="text-xs text-muted-soft" title="단기예보는 약 3일치만 제공돼요">
        🗓️ 예보 아직 없음
      </span>
    );
  }

  const meta = WEATHER_META[weather.condition];

  if (compact) {
    return (
      <span title={meta.labelKo} aria-label={meta.labelKo}>
        {meta.emoji}
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <span aria-hidden>{meta.emoji}</span>
      <span className="font-medium text-ink-soft">{meta.labelKo}</span>
      {weather.tempMin != null && weather.tempMax != null && (
        <span>
          {weather.tempMin}° / {weather.tempMax}°
        </span>
      )}
      {weather.pop != null && weather.pop >= 30 && (
        <span className="text-brand-700">☔ {weather.pop}%</span>
      )}
    </span>
  );
}
