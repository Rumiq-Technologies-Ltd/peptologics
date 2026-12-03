import { describe, expect, it } from "vitest";

import { greetingForHour } from "./greeting";

describe("greetingForHour", () => {
  it.each([
    [0, "Good morning"],
    [11, "Good morning"],
    [12, "Good afternoon"],
    [17, "Good afternoon"],
    [18, "Good evening"],
    [23, "Good evening"],
  ])("hour %d is %s", (hour, text) => {
    expect(greetingForHour(hour)).toBe(text);
  });
});
