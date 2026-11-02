import { describe, expect, it, vi } from "vitest";
import { fetchWithTimeout } from "@/lib/httpTimeout";

describe("fetchWithTimeout", () => {
  it("성공 시 응답을 그대로 반환하고 signal(AbortSignal)을 주입한다", async () => {
    const fake = vi.fn(async (_input: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    const res = await fetchWithTimeout(fake, "http://x", { method: "GET" });
    expect(res.status).toBe(200);
    expect(fake).toHaveBeenCalledOnce();
  });

  it("타임아웃(DOMException TimeoutError)을 명확한 메시지로 정규화한다", async () => {
    const fake = (async () => {
      throw new DOMException("aborted", "TimeoutError");
    }) as unknown as typeof fetch;

    await expect(
      fetchWithTimeout(fake, "http://x", {}, 8000, "Nearby Search"),
    ).rejects.toThrow("Nearby Search 응답 시간 초과(8000ms)");
  });

  it("타임아웃이 아닌 에러는 그대로 전파한다", async () => {
    const fake = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;

    await expect(fetchWithTimeout(fake, "http://x", {})).rejects.toThrow(
      "network down",
    );
  });
});
