// Connected-mode transport: Gemini by API key, or a local Ollama.
// One pipeline, two transports: callers send the same prompt the copy/paste
// flow builds and feed the reply text into the same checker. Provider
// specifics (endpoint, model name, error mapping) live here only, so a
// second provider later is an addition, not a rewrite.

export type AiErrorKind = 'bad-key' | 'quota' | 'network' | 'model' | 'blocked' | 'empty' | 'http';

export class AiError extends Error {
  kind: AiErrorKind;
  constructor(kind: AiErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;
const realFetch: FetchFn = (url, init) => fetch(url, init);

async function call(fetchFn: FetchFn, url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...init, signal: ctl.signal });
  } catch {
    throw new AiError('network', 'Could not reach the AI. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
}

async function jsonBody(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

// ---------------- Gemini (Robot mode) ----------------

/** Curated Robot models. This list is the one place to update when Google
 *  introduces or retires a model: add/remove an entry and, if needed, move
 *  `recommended`. Stored choices that leave the list resolve to the
 *  recommended model instead of breaking. */
export interface GeminiModelChoice {
  id: string;
  name: string;
  detail: string;
  recommended?: boolean;
}
export const GEMINI_MODELS: readonly GeminiModelChoice[] = [
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash-Lite',
    detail: 'Capable, fast, about 500 requests a day.',
    recommended: true,
  },
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    detail: 'Stronger, only about 20 free requests a day.',
  },
  {
    id: 'gemini-helium',
    name: 'Gemini Helium',
    detail: 'Powerful, only about 20 free requests a day.',
  },
];
export const RECOMMENDED_GEMINI_MODEL = GEMINI_MODELS.find((m) => m.recommended) ?? GEMINI_MODELS[0];
/** Back-compatible name for the recommended/default model. */
export const GEMINI_MODEL = RECOMMENDED_GEMINI_MODEL.id;
export function resolveGeminiModel(saved: string | null | undefined): GeminiModelChoice {
  return GEMINI_MODELS.find((m) => m.id === saved) ?? RECOMMENDED_GEMINI_MODEL;
}
/** A key long enough to be worth asking Google about. No prefix check:
 *  Google keys have used more than one prefix, and validation decides. */
export function plausibleGeminiKey(key: string): boolean {
  const k = key.trim();
  return k.length >= 16 && !/\s/.test(k);
}
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export function geminiModelUrl(model = GEMINI_MODEL): string {
  return `${GEMINI_BASE}/models/${model}`;
}
export function geminiGenerateUrl(model = GEMINI_MODEL): string {
  return `${GEMINI_BASE}/models/${model}:generateContent`;
}

export function geminiRequestBody(prompt: string): string {
  return JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] });
}

/** Map a Gemini error body to a plain message. Never show a raw error code. */
export function geminiError(status: number, body: Record<string, unknown>): AiError {
  const err = (body.error ?? {}) as { message?: string; status?: string };
  const text = `${err.status ?? ''} ${err.message ?? ''}`;
  if ((status === 400 && /api key/i.test(text)) || status === 401 || status === 403) {
    return new AiError('bad-key', 'Google did not accept that key. Check for extra spaces, or make a new key in AI Studio.');
  }
  if (status === 429) {
    return new AiError('quota', 'The free Gemini limit for today is used up. It resets at midnight Pacific time. Copy and paste works meanwhile.');
  }
  if (status === 404) {
    return new AiError('model', 'That Gemini model is not available to this key anymore. This is a change on Google\u2019s side, not something you did.');
  }
  if (status >= 500) {
    return new AiError('http', 'Gemini had a problem on its side. Wait a minute and try again.');
  }
  return new AiError('http', 'Gemini turned the request down. Try again, or use copy and paste meanwhile.');
}

/** Pull the reply text out of a generateContent response. */
export function geminiReplyText(body: Record<string, unknown>): string {
  const feedback = body.promptFeedback as { blockReason?: string } | undefined;
  if (feedback?.blockReason) {
    throw new AiError('blocked', 'Gemini would not draft from those answers. Try rewording, or use copy and paste with another AI.');
  }
  const candidates = body.candidates as { content?: { parts?: { text?: string }[] }; finishReason?: string }[] | undefined;
  const text = (candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  if (!text.trim()) {
    throw new AiError('empty', 'Gemini sent back an empty reply. Try again; a retry spends another request.');
  }
  return text;
}

/** Lightweight key check: reading the model spends no generation quota. */
export async function validateGeminiKey(key: string, model = GEMINI_MODEL, fetchFn: FetchFn = realFetch): Promise<void> {
  const res = await call(fetchFn, geminiModelUrl(resolveGeminiModel(model).id), { headers: { 'x-goog-api-key': key } }, 30_000);
  if (!res.ok) throw geminiError(res.status, await jsonBody(res));
}

export async function geminiGenerate(key: string, prompt: string, model = GEMINI_MODEL, fetchFn: FetchFn = realFetch): Promise<string> {
  const res = await call(fetchFn, geminiGenerateUrl(resolveGeminiModel(model).id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: geminiRequestBody(prompt),
  }, 180_000);
  const body = await jsonBody(res);
  if (!res.ok) throw geminiError(res.status, body);
  return geminiReplyText(body);
}

// ---------------- Ollama (Nerd mode) ----------------

export const OLLAMA_DEFAULT_ADDRESS = 'http://localhost:11434';

/** Accept "localhost:11434" as typed; store one canonical form. */
export function normalizeOllamaAddress(raw: string): string {
  let a = raw.trim().replace(/\/+$/, '');
  if (!a) a = OLLAMA_DEFAULT_ADDRESS;
  if (!/^https?:\/\//i.test(a)) a = `http://${a}`;
  return a;
}

export function ollamaRequestBody(model: string, prompt: string): string {
  return JSON.stringify({ model, stream: false, messages: [{ role: 'user', content: prompt }] });
}

export function ollamaModelNames(body: Record<string, unknown>): string[] {
  const models = body.models as { name?: string }[] | undefined;
  return (models ?? []).map((m) => m.name ?? '').filter(Boolean);
}

export function ollamaReplyText(body: Record<string, unknown>): string {
  const message = body.message as { content?: string } | undefined;
  const text = message?.content ?? '';
  if (!text.trim()) {
    throw new AiError('empty', 'The local model sent back an empty reply. Try again, or pick a bigger model.');
  }
  return text;
}

function ollamaUnreachable(address: string): AiError {
  return new AiError('network', `Could not reach Ollama at ${address}. Make sure Ollama is running, and that this page is allowed in OLLAMA_ORIGINS (see the setup notes).`);
}

export async function ollamaListModels(address: string, fetchFn: FetchFn = realFetch): Promise<string[]> {
  let res: Response;
  try {
    res = await call(fetchFn, `${address}/api/tags`, {}, 15_000);
  } catch {
    throw ollamaUnreachable(address);
  }
  if (!res.ok) throw ollamaUnreachable(address);
  return ollamaModelNames(await jsonBody(res));
}

export async function ollamaGenerate(address: string, model: string, prompt: string, fetchFn: FetchFn = realFetch): Promise<string> {
  let res: Response;
  try {
    res = await call(fetchFn, `${address}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: ollamaRequestBody(model, prompt),
    }, 600_000);
  } catch {
    throw ollamaUnreachable(address);
  }
  const body = await jsonBody(res);
  if (res.status === 404) {
    throw new AiError('model', `Ollama does not have the model "${model}" anymore. Check the connection and pick a model it lists.`);
  }
  if (!res.ok) {
    throw new AiError('http', 'Ollama turned the request down. Try again, or pick a different model.');
  }
  return ollamaReplyText(body);
}
