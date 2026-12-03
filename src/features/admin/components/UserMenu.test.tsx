import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { initialsFromEmail, UserMenu } from "./UserMenu";

describe("initialsFromEmail", () => {
  it("uses two letters from the name part", () => {
    expect(initialsFromEmail("fasih.shaukat@example.com")).toBe("FS");
    expect(initialsFromEmail("anas@example.com")).toBe("AN");
  });
});

describe("UserMenu", () => {
  it("opens with the email, the role and what it allows, and a Sign out link", async () => {
    const user = userEvent.setup();
    render(<UserMenu email="owner@example.com" role="owner" />);

    await user.click(screen.getByRole("button", { name: "Account menu" }));

    expect(screen.getByText("owner@example.com")).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.getByText(/staff, settings and legal text/)).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toHaveAttribute(
      "href",
      "/api/auth/sign-out",
    );
  });

  it("describes the editor role and closes with Escape", async () => {
    const user = userEvent.setup();
    render(<UserMenu email="editor@example.com" role="editor" />);

    await user.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByText("Editor")).toBeInTheDocument();
    expect(screen.getByText(/Products, orders, customers and website content/)).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Account menu" })).toHaveFocus();
  });
});
