import { beforeEach, describe, expect, it, vi } from "vitest";

import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  service: { create: vi.fn(), update: vi.fn(), setTurnedOff: vi.fn() },
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/admin/authorize.server", () => ({
  requireAdmin: mocks.requireAdmin,
  requestId: async () => "req-1",
}));
vi.mock("@/features/admin/discounts/services/container.server", () => ({
  getDiscountAdmin: () => mocks.service,
}));

import {
  createDiscountAction,
  setDiscountTurnedOffAction,
  updateDiscountAction,
} from "@/features/admin/discounts/actions/discountActions";

const ID = "11111111-1111-4111-8111-111111111111";
const OUTCOME = { success: true, data: { discount: { id: ID, status: "active" } } };

const ALL_ACTIONS: [string, () => Promise<unknown>][] = [
  ["create", () => createDiscountAction({})],
  ["update", () => updateDiscountAction(ID, 1, {})],
  ["turn off", () => setDiscountTurnedOffAction(ID, 1, true)],
  ["turn back on", () => setDiscountTurnedOffAction(ID, 1, false)],
];

/** The real role order, so an Editor is refused exactly as the server refuses one. */
function signedInAs(role: AdminRole): void {
  mocks.requireAdmin.mockImplementation(async (options: { role: AdminRole }) => {
    if (!roleSatisfies(role, options.role)) throw new Error("NEXT_REDIRECT /admin/owner-only");
    return { email: `${role}@example.com`, role };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const fn of Object.values(mocks.service)) fn.mockResolvedValue(OUTCOME);
});

describe("Owner only (D48)", () => {
  it.each(ALL_ACTIONS)("refuses an Editor on %s before doing anything", async (_name, run) => {
    signedInAs("editor");

    await expect(run()).rejects.toThrow("NEXT_REDIRECT");

    for (const fn of Object.values(mocks.service)) expect(fn).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each(ALL_ACTIONS)("requires the Owner and a same-origin write on %s", async (_name, run) => {
    signedInAs("owner");

    await run();

    expect(mocks.requireAdmin).toHaveBeenCalledWith({ role: "owner", mutating: true });
  });
});

describe("saving", () => {
  beforeEach(() => signedInAs("owner"));

  it("refreshes the whole public site so the strip, badges and cart follow within a minute", async () => {
    const result = await createDiscountAction({ any: "thing" });

    expect(result).toMatchObject({ success: true, message: "Discount created." });
    expect(mocks.service.create).toHaveBeenCalledWith(
      { any: "thing" },
      expect.objectContaining({ email: "owner@example.com", role: "owner", requestId: "req-1" }),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("says the strip is back to the shipping line when a discount is turned off", async () => {
    const result = await setDiscountTurnedOffAction(ID, 1, true);

    expect(result).toMatchObject({ success: true });
    expect(result.success && result.message).toMatch(/shipping line/);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("turns off with the true flag only, whatever the browser sent", async () => {
    await setDiscountTurnedOffAction(ID, 1, "yes" as unknown as boolean);
    expect(mocks.service.setTurnedOff).toHaveBeenCalledWith(ID, 1, false, expect.anything());
  });

  it("does not refresh the site when the save failed, and passes the field errors on", async () => {
    mocks.service.update.mockResolvedValue({
      success: false,
      code: "VALIDATION_FAILED",
      message: "Check the highlighted fields and try again.",
      fieldErrors: { code: ["Another discount already uses that code."] },
    });

    const result = await updateDiscountAction(ID, 1, {});

    expect(result).toMatchObject({
      success: false,
      code: "VALIDATION_FAILED",
      fieldErrors: { code: ["Another discount already uses that code."] },
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("maps a stale version to the conflict state", async () => {
    mocks.service.update.mockResolvedValue({
      success: false,
      code: "VERSION_CONFLICT",
      message: "This discount changed since you opened it. Reload.",
    });
    expect(await updateDiscountAction(ID, 1, {})).toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("rejects a malformed id or version without calling the service", async () => {
    expect(await updateDiscountAction("not-a-uuid", 1, {})).toMatchObject({ success: false });
    expect(await updateDiscountAction(ID, -1, {})).toMatchObject({ success: false });
    expect(mocks.service.update).not.toHaveBeenCalled();
  });
});
