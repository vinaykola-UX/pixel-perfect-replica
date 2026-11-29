import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryEditor } from "@/features/memories/memories";
import { PrototypeProvider, usePrototype } from "@/services/store";

function RecordCount() {
  const { memories } = usePrototype();
  return <output aria-label="Session memory count">{memories.length}</output>;
}
afterEach(cleanup);
describe("Explicit memory confirmation", () => {
  it("cancels without saving or reporting a successful confirmation", () => {
    const onClose = vi.fn();
    render(
      <PrototypeProvider>
        <MemoryEditor open proposed="My exam is on Monday" onClose={onClose} />
        <RecordCount />
      </PrototypeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/ }));
    expect(onClose).toHaveBeenCalledWith(false);
    expect(screen.getByLabelText("Session memory count").textContent).toBe("0");
  });
  it("creates one session memory only after the explicit save", () => {
    const onClose = vi.fn();
    render(
      <PrototypeProvider>
        <MemoryEditor open proposed="My exam is on Monday" onClose={onClose} />
        <RecordCount />
      </PrototypeProvider>,
    );
    expect(screen.getByLabelText("Session memory count").textContent).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "Save for this session" }));
    expect(onClose).toHaveBeenCalledWith(true);
    expect(screen.getByLabelText("Session memory count").textContent).toBe("1");
  });
});
