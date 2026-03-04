export interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

export interface ChatSSEEvent {
  event: "thinking" | "tool_call" | "answer" | "error";
  message?: string;
  tool?: string;
  text?: string;
}

export function streamChat(
  message: string,
  history: ChatMsg[],
  onEvent: (evt: ChatSSEEvent) => void,
  onDone: () => void,
  onError: (err: string) => void
): () => void {
  let cancelled = false;

  (async () => {
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });

      if (!res.ok) {
        const text = await res.text();
        onError(`API error ${res.status}: ${text}`);
        return;
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (!cancelled) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const raw = line.slice(6).trim();
            if (!raw) continue;
            try {
              const evt: ChatSSEEvent = JSON.parse(raw);
              onEvent(evt);
            } catch {
              // skip malformed lines
            }
          }
        }
      }

      if (!cancelled) onDone();
    } catch (e) {
      if (!cancelled) onError(String(e));
    }
  })();

  return () => {
    cancelled = true;
  };
}
