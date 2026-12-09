import { expect, it, vi } from "vitest";
import { attachModalDrag, resetModalCardPosition } from "../app/src/renderer/modules/modal-drag";

it("checks the current drag policy when the header is pressed", () => {
  const card = { getBoundingClientRect: vi.fn() };
  const header = { addEventListener: vi.fn() };
  const modal = {
    querySelector: (selector: string) => selector === ".modal-card" ? card : header,
  } as unknown as HTMLElement;
  const canDrag = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  attachModalDrag(modal, canDrag);
  const press = header.addEventListener.mock.calls[0][1];
  const closest = vi.fn().mockReturnValue({});
  const event = { button: 0, target: { closest } };

  press(event);
  expect(closest).not.toHaveBeenCalled();
  press(event);
  expect(closest).toHaveBeenCalledWith("button");
  expect(card.getBoundingClientRect).not.toHaveBeenCalled();
});

it("clears the inline positioning and sizing applied during a drag", () => {
  const removeProperty = vi.fn();
  const modal = {
    querySelector: () => ({ style: { removeProperty } }),
  } as unknown as HTMLElement;

  resetModalCardPosition(modal);

  expect(removeProperty.mock.calls.flat()).toEqual([
    "position", "left", "top", "transform", "margin", "width", "max-width",
  ]);
});
