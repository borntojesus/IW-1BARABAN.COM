import { ref } from "vue";

// Client for the chat API on the homelab (api.1baraban.com).
// Contract: docs/research/ai-chat-plan.md §2 and the shared contract in the P1/P3 brief.

export type RefusalReason =
  | "prediction"
  | "minor"
  | "self_excluded"
  | "problem_gambling"
  | "jurisdiction"
  | "off_topic"
  | "injection";

export type ChatCard = {
  operator_id: string;
  name: string;
  reason: string[];
  licence: {
    regulator: string;
    number: string;
    status: string;
    checked: string;
  };
  app_links: { ios?: string; android?: string };
  href: string;
};

export type HelpLink = { label: string; href: string };

type ChatResponse = {
  id: string;
  intent: string;
  refused: boolean;
  refusal_reason?: RefusalReason;
  text: string;
  text_pending: boolean;
  cards: ChatCard[];
  disclaimer: string;
  help_links: HelpLink[];
  engine: "template" | "codex" | "cache";
};

type ChatPoll = { id: string; text: string; engine: string; done: boolean };

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  // assistant only
  id?: string;
  kind?: "answer" | "error";
  refused?: boolean;
  refusalReason?: RefusalReason;
  pending?: boolean;
  cards?: ChatCard[];
  helpLinks?: HelpLink[];
  disclaimer?: string;
  // static guide pages shown when the API cannot answer
  fallbackLinks?: HelpLink[];
  citations?: { name: string; href: string }[];
};

export const MAX_QUESTION = 300;
const POLL_EVERY_MS = 1500;
const POLL_FOR_MS = 20000;
const REQUEST_TIMEOUT_MS = 15000;
const SESSION_KEY = "1b-chat-session";
const BLOCK_KEY = "1b-chat-blocked";

// Static pages that answer most questions without the API.
export const GUIDE_LINKS: HelpLink[] = [
  { label: "Sports betting guide", href: "/sports-betting" },
  { label: "Compare operators", href: "/compare" },
  { label: "How we check operators", href: "/methodology" },
  { label: "Responsible gambling help", href: "/responsible-gambling" },
];

const messages = ref<ChatMessage[]>([]);
const isStreaming = ref(false);
// Set when the API says the visitor is under 18: the chat stays closed for this session.
const blocked = ref(false);

function apiBase(): string {
  const base = String(
    useRuntimeConfig().public.chatApiBase || "https://api.1baraban.com",
  );
  return base.replace(/\/+$/, "");
}

function sessionId(): string {
  if (typeof window === "undefined") return "";
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  ms: number,
): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

function errorMessage(content: string, withGuides = true): ChatMessage {
  return {
    role: "assistant",
    kind: "error",
    content,
    fallbackLinks: withGuides ? GUIDE_LINKS : undefined,
    timestamp: Date.now(),
  };
}

const UNAVAILABLE =
  "The chat is temporarily unavailable. Our guides below cover licensed operators, apps and payment methods in the meantime.";

async function pollForText(msg: ChatMessage) {
  const until = Date.now() + POLL_FOR_MS;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, POLL_EVERY_MS));
    try {
      const res = await fetchWithTimeout(
        `${apiBase()}/v1/chat/${encodeURIComponent(msg.id!)}`,
        { method: "GET" },
        5000,
      );
      if (!res.ok) continue;
      const data = (await res.json()) as ChatPoll;
      if (data.done) {
        if (data.text?.trim()) msg.content = data.text;
        break;
      }
    } catch {
      // keep the template text; try again until the deadline
    }
  }
  msg.pending = false;
}

export function useChat() {
  const initBlock = () => {
    if (typeof window === "undefined") return;
    blocked.value = sessionStorage.getItem(BLOCK_KEY) === "1";
  };

  /**
   * Ask the API. `getToken` returns a fresh Turnstile token, or undefined when
   * Turnstile is not configured (dev), in which case no token is sent.
   */
  const send = async (
    text: string,
    getToken?: () => Promise<string | undefined>,
  ) => {
    const question = text.trim().slice(0, MAX_QUESTION);
    if (!question || isStreaming.value || blocked.value) return;
    messages.value.push({
      role: "user",
      content: question,
      timestamp: Date.now(),
    });
    isStreaming.value = true;

    try {
      const token = getToken ? await getToken() : undefined;
      const body: Record<string, string> = {
        question,
        session_id: sessionId(),
        lang: "en",
      };
      if (token) body.turnstile_token = token;

      let res: Response;
      try {
        res = await fetchWithTimeout(
          `${apiBase()}/v1/chat`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
          REQUEST_TIMEOUT_MS,
        );
      } catch {
        messages.value.push(errorMessage(UNAVAILABLE));
        return;
      }

      if (res.status === 429) {
        let wait = 0;
        try {
          wait = Number((await res.json())?.retry_after) || 0;
        } catch {}
        const when =
          wait > 0
            ? `in ${wait < 120 ? `${Math.ceil(wait)} seconds` : `${Math.ceil(wait / 60)} minutes`}`
            : "in a few minutes";
        messages.value.push(
          errorMessage(
            `You have asked a lot of questions in a short time. Please try again ${when}.`,
            false,
          ),
        );
        return;
      }
      if (res.status === 400) {
        messages.value.push(
          errorMessage(
            `We could not read that question. Please ask in plain words, up to ${MAX_QUESTION} characters.`,
            false,
          ),
        );
        return;
      }
      if (res.status === 403) {
        messages.value.push(
          errorMessage(
            "We could not confirm this request came from a person. Please reload the page and try again. Our guides are below if it keeps happening.",
          ),
        );
        return;
      }
      if (!res.ok) {
        messages.value.push(errorMessage(UNAVAILABLE));
        return;
      }

      let data: ChatResponse;
      try {
        data = (await res.json()) as ChatResponse;
      } catch {
        messages.value.push(errorMessage(UNAVAILABLE));
        return;
      }

      messages.value.push({
        role: "assistant",
        kind: "answer",
        id: data.id,
        content: data.text,
        refused: data.refused,
        refusalReason: data.refusal_reason,
        pending: !!data.text_pending && !!data.id,
        cards: data.refused ? [] : (data.cards ?? []),
        helpLinks: data.help_links ?? [],
        disclaimer: data.disclaimer,
        timestamp: Date.now(),
      });
      // Read back through the reactive array so later mutations re-render.
      const msg = messages.value[messages.value.length - 1]!;

      if (data.refused && data.refusal_reason === "minor") {
        blocked.value = true;
        sessionStorage.setItem(BLOCK_KEY, "1");
      }
      if (msg.pending) void pollForText(msg);
    } finally {
      isStreaming.value = false;
    }
  };

  /** Count a click on an operator card, then let the browser follow the link. */
  const trackClick = (id: string | undefined, operatorId: string) => {
    if (typeof navigator === "undefined" || !id) return;
    const url = `${apiBase()}/v1/click`;
    const payload = JSON.stringify({ id, operator_id: operatorId });
    // text/plain keeps the beacon a CORS "simple" request (no preflight); the API parses JSON.
    const blob = new Blob([payload], { type: "text/plain;charset=UTF-8" });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url, blob)) return;
    } catch {}
    try {
      void fetch(url, {
        method: "POST",
        body: blob,
        keepalive: true,
        mode: "no-cors",
      });
    } catch {}
  };

  const reset = () => {
    messages.value = [];
  };

  return { messages, isStreaming, blocked, initBlock, send, trackClick, reset };
}
