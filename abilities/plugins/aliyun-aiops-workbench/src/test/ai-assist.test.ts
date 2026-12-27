import { describe, expect, it, vi } from "vitest";
import { createAiAssist } from "../shared/ai-assist";
import { makeT } from "./test-support";

describe("createAiAssist", () => {
  it("inserts text into the chat input and reports success", () => {
    const insertText = vi.fn();
    const notify = vi.fn();
    const ai = createAiAssist({ conversation: { insertText, sendPrompt: vi.fn() }, notify, t: makeT() });
    expect(ai.insertText("hello prompt")).toBe(true);
    expect(insertText).toHaveBeenCalledWith("hello prompt");
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
  });

  it("sends prompts to the active conversation and handles queued results", async () => {
    const sendPrompt = vi.fn(async () => ({ status: "sent" as const }));
    const notify = vi.fn();
    const ai = createAiAssist({
      conversation: { insertText: vi.fn(), sendPrompt },
      notify,
      t: makeT(),
    });
    await expect(ai.sendPrompt("inspect ecs")).resolves.toBe("sent");
    expect(sendPrompt).toHaveBeenCalledWith("inspect ecs");
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ variant: "success", message: "Prompt sent to Astravia." }));

    const queued = createAiAssist({
      conversation: { insertText: vi.fn(), sendPrompt: vi.fn(async () => ({ status: "queued" as const })) },
      notify: vi.fn(),
      t: makeT(),
    });
    await expect(queued.sendPrompt("q")).resolves.toBe("queued");
  });

  it("falls back to insertText + notify when sendPrompt rejects or fails", async () => {
    const insertText = vi.fn();
    const notify = vi.fn();
    const ai = createAiAssist({
      conversation: {
        insertText,
        sendPrompt: vi.fn(async () => {
          throw new Error("no active conversation");
        }),
      },
      notify,
      t: makeT(),
    });
    await expect(ai.sendPrompt("fallback prompt")).resolves.toBe("fallback-inserted");
    expect(insertText).toHaveBeenCalledWith("fallback prompt");
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "warning", message: "No active conversation. The prompt was placed in the chat input instead." }),
    );

    const failedStatus = createAiAssist({
      conversation: { insertText, sendPrompt: vi.fn(async () => ({ status: "failed" as const, error: { message: "x" } })) },
      notify: vi.fn(),
      t: makeT("zh"),
    });
    await expect(failedStatus.sendPrompt("again")).resolves.toBe("fallback-inserted");
    expect(insertText).toHaveBeenCalledWith("again");
  });

  it("reports failure when neither send nor insert is available", async () => {
    const notify = vi.fn();
    const ai = createAiAssist({ conversation: null, notify, t: makeT() });
    expect(ai.insertText("x")).toBe(false);
    await expect(ai.sendPrompt("x")).resolves.toBe("failed");
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ variant: "error" }));
  });
});
