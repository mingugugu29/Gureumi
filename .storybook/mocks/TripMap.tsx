import type { TripMapProps } from '../../components/trip/TripMap';
import RealTripMap from '../../components/trip/TripMap';
import { hasLiveMapKey } from './MapSettings';

export default function TripMap({ base, groups, onMarkerClick }: TripMapProps) {
  if (hasLiveMapKey()) return <RealTripMap base={base} groups={groups} onMarkerClick={onMarkerClick} />;
  return <div className="glass-card relative overflow-hidden p-5" style={{ minHeight: 220 }}>
    <p className="text-sm font-semibold">지도 영역 · Storybook 대체 화면</p>
    <p className="mt-1 text-xs text-muted">화면 위의 Google 지도 API 키 칸에서 키를 입력하면 실제 지도가 나타납니다.</p>
    <p className="mt-4 text-xs text-muted">출발 위치 {base.lat.toFixed(3)}, {base.lng.toFixed(3)}</p>
    <div className="mt-4 flex flex-wrap gap-2">{groups.flatMap(group => group.stops.map((stop, i) => <button key={stop.id} type="button" className="btn-glass px-3 py-2 text-xs" onClick={() => onMarkerClick?.(stop.id)}>{group.dayIndex}일차 · {i + 1}. {stop.place.name}</button>))}</div>
  </div>;
}
