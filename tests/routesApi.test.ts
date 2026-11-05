import { describe, expect, it } from "vitest";
import {
  buildComputeRoutesBody,
  MAX_ROUTE_POINTS,
  parseComputeRoutes,
  parseDurationSeconds,
  ROUTES_FIELD_MASK,
} from "@/modules/trip/routesApi";

const a = { lat: 37.5, lng: 127.0 };
const b = { lat: 37.51, lng: 127.0 };
const c = { lat: 37.52, lng: 127.0 };

describe("buildComputeRoutesBody", () => {
  it("지점이 2개면 중간 지점 없이 출발·도착만", () => {
    const body = buildComputeRoutesBody([a, b], "walk") as Record<string, unknown>;
    expect(body.travelMode).toBe("WALK");
    expect(body.intermediates).toBeUndefined();
  });

  it("3개 이상은 가운데가 intermediates 로 묶인다 (Day당 1콜)", () => {
    const body = buildComputeRoutesBody([a, b, c], "walk") as Record<string, unknown>;
    expect(body.intermediates).toHaveLength(1);
  });

  it("도보에는 routingPreference 를 넣지 않는다 (400 방지)", () => {
    const body = buildComputeRoutesBody([a, b], "walk") as Record<string, unknown>;
    expect(body.routingPreference).toBeUndefined();
  });

  it("차는 교통정보 없는 등급으로 고정한다 (비용)", () => {
    const body = buildComputeRoutesBody([a, b], "drive") as Record<string, unknown>;
    expect(body.travelMode).toBe("DRIVE");
    expect(body.routingPreference).toBe("TRAFFIC_UNAWARE");
  });

  it("순서 최적화는 요청하지 않는다 — 순서는 일행이 정한다", () => {
    const body = buildComputeRoutesBody([a, b, c], "walk") as Record<string, unknown>;
    expect(body.optimizeWaypointOrder).toBeUndefined();
  });

  it("지점이 2개 미만이거나 상한을 넘으면 null", () => {
    expect(buildComputeRoutesBody([a], "walk")).toBeNull();
    const many = Array.from({ length: MAX_ROUTE_POINTS + 1 }, () => a);
    expect(buildComputeRoutesBody(many, "walk")).toBeNull();
  });

  it("FieldMask 는 거리·시간만 받는다 (등급 상승 방지)", () => {
    expect(ROUTES_FIELD_MASK).not.toContain("steps");
    expect(ROUTES_FIELD_MASK).not.toContain("polyline");
    expect(ROUTES_FIELD_MASK).toContain("routes.legs.duration");
  });
});

describe("parseDurationSeconds", () => {
  it("'123s' 를 초로 읽는다", () => {
    expect(parseDurationSeconds("123s")).toBe(123);
    expect(parseDurationSeconds("123.4s")).toBe(123.4);
  });

  it("이상한 값은 null", () => {
    expect(parseDurationSeconds("abc")).toBeNull();
    expect(parseDurationSeconds(undefined)).toBeNull();
    expect(parseDurationSeconds("123")).toBeNull();
  });
});

describe("parseComputeRoutes", () => {
  const good = {
    routes: [
      {
        legs: [
          { distanceMeters: 1200, duration: "900s" },
          { distanceMeters: 400, duration: "310s" },
        ],
      },
    ],
  };

  it("구간별 거리·분을 뽑는다", () => {
    const r = parseComputeRoutes(good, 2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.legs).toEqual([
      { distanceM: 1200, minutes: 15 },
      { distanceM: 400, minutes: 5 },
    ]);
  });

  it("구간 수가 기대와 다르면 실패로 돌려준다(한 칸 밀림 방지)", () => {
    const r = parseComputeRoutes(good, 3);
    expect(r.ok).toBe(false);
  });

  it("경로가 없으면 실패", () => {
    expect(parseComputeRoutes({ routes: [] }, 1).ok).toBe(false);
    expect(parseComputeRoutes({}, 1).ok).toBe(false);
    expect(parseComputeRoutes(null, 1).ok).toBe(false);
  });

  it("값이 빠진 구간이 있으면 실패", () => {
    const r = parseComputeRoutes(
      { routes: [{ legs: [{ distanceMeters: 100 }] }] },
      1,
    );
    expect(r.ok).toBe(false);
  });

  it("0초가 아니면 최소 1분으로 올린다", () => {
    const r = parseComputeRoutes(
      { routes: [{ legs: [{ distanceMeters: 20, duration: "12s" }] }] },
      1,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.legs[0].minutes).toBe(1);
  });

  it("같은 자리(0m·0s)는 0분 그대로 둔다", () => {
    const r = parseComputeRoutes(
      { routes: [{ legs: [{ distanceMeters: 0, duration: "0s" }] }] },
      1,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.legs[0]).toEqual({ distanceM: 0, minutes: 0 });
  });
});
