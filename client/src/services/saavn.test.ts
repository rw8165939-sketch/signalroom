import { afterEach, describe, expect, it, vi } from "vitest";
import { searchSaavn, secondsToClock } from "./saavn";

describe("Saavn client adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("forms a direct JioSaavn archive request with the supplied search contract", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchSaavn("A.R. Rahman", 7)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("https://www.jiosaavn.com/api.php?");
    expect(fetchMock.mock.calls[0]?.[0]).toContain("__call=search.getResults");
    expect(fetchMock.mock.calls[0]?.[0]).toContain("q=A.R.+Rahman");
    expect(fetchMock.mock.calls[0]?.[0]).toContain("n=7");
  });

  it("uses the ZIP’s AllOrigins fallback only after the direct browser request fails", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [] }) });
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchSaavn("Signal Room")).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("www.jiosaavn.com/api.php");
    expect(fetchMock.mock.calls[1]?.[0]).toMatch(/^https:\/\/api\.allorigins\.win\/raw\?url=/);
  });

  it("formats playback times for the transport display", () => {
    expect(secondsToClock(0)).toBe("0:00");
    expect(secondsToClock(73.8)).toBe("1:13");
  });
});
