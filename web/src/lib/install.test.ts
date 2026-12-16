import { describe, expect, it } from "vitest";
import { detectPlatform } from "./install";

describe("platform detection for the home-screen instructions", () => {
  it("recognizes Android phones", () => {
    const agent = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
    expect(detectPlatform(agent, 5)).toBe("android");
  });

  it("recognizes iPhones, and iPads that present themselves as a Mac", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1";
    const ipad = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15";
    expect(detectPlatform(iphone, 5)).toBe("ios");
    expect(detectPlatform(ipad, 5)).toBe("ios");
  });

  it("treats computers as other, so the card is not shown there", () => {
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
    expect(detectPlatform(mac, 0)).toBe("other");
  });
});
