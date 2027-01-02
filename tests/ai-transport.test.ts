import { describe, expect, it, vi } from 'vitest';
import {
  AiError, GEMINI_MODEL, GEMINI_MODELS, RECOMMENDED_GEMINI_MODEL, geminiError, geminiGenerate, geminiGenerateUrl, geminiReplyText,
  geminiRequestBody, normalizeOllamaAddress, ollamaGenerate, ollamaListModels,
  ollamaModelNames, ollamaReplyText, ollamaRequestBody, plausibleGeminiKey, resolveGeminiModel, validateGeminiKey, type FetchFn,
} from '../src/core/ai-transport.ts';

const res = (status: number, body: unknown): Response =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

describe('gemini transport', () => {
  it('builds the generateContent request with the key in a header, not the URL', async () => {
    const fetchFn = vi.fn<FetchFn>(async () =>
      res(200, { candidates: [{ content: { parts: [{ text: 'draft ' }, { text: 'reply' }] } }] }));
    await expect(geminiGenerate('secret-key', 'the prompt', GEMINI_MODEL, fetchFn)).resolves.toBe('draft reply');
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(geminiGenerateUrl());
    expect(url).toContain(GEMINI_MODEL);
    expect(url).not.toContain('secret-key');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-key');
    expect(JSON.parse(init?.body as string)).toEqual({ contents: [{ parts: [{ text: 'the prompt' }] }] });
    expect(geminiRequestBody('p')).toContain('"text":"p"');
  });

  it('validates a key with a model read, spending no generation', async () => {
    const fetchFn = vi.fn<FetchFn>(async () => res(200, { name: `models/${GEMINI_MODEL}` }));
    await expect(validateGeminiKey('k', GEMINI_MODEL, fetchFn)).resolves.toBeUndefined();
    expect(fetchFn.mock.calls[0][1]?.method).toBeUndefined();
  });

  it('maps errors to plain kinds', async () => {
    const bad = vi.fn<FetchFn>(async () => res(400, { error: { status: 'INVALID_ARGUMENT', message: 'API key not valid' } }));
    await expect(validateGeminiKey('nope', GEMINI_MODEL, bad)).rejects.toMatchObject({ kind: 'bad-key' });
    expect(geminiError(429, {}).kind).toBe('quota');
    expect(geminiError(429, {}).message).toContain('midnight Pacific');
    expect(geminiError(404, {}).kind).toBe('model');
    expect(geminiError(403, {}).kind).toBe('bad-key');
    expect(geminiError(503, {}).kind).toBe('http');
  });

  it('network failure is its own kind', async () => {
    const down = vi.fn<FetchFn>(async () => { throw new TypeError('Failed to fetch'); });
    await expect(geminiGenerate('k', 'p', GEMINI_MODEL, down)).rejects.toMatchObject({ kind: 'network' });
  });

  it('offers three curated models and resolves removed choices to recommended', () => {
    expect(GEMINI_MODELS.map((m) => m.id)).toEqual([
      'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-helium',
    ]);
    expect(RECOMMENDED_GEMINI_MODEL.id).toBe('gemini-3.5-flash-lite');
    expect(resolveGeminiModel('gemini-helium').name).toBe('Gemini Helium');
    expect(resolveGeminiModel('gemini-removed').id).toBe(RECOMMENDED_GEMINI_MODEL.id);
    expect(resolveGeminiModel('').id).toBe(RECOMMENDED_GEMINI_MODEL.id);
    expect(resolveGeminiModel(undefined).id).toBe(RECOMMENDED_GEMINI_MODEL.id);
  });

  it('accepts plausible keys of either prefix family, rejects short or spaced text', () => {
    expect(plausibleGeminiKey('AIzaSy1234567890abcd')).toBe(true);
    expect(plausibleGeminiKey('AQ.Ab1234567890abcd')).toBe(true);
    expect(plausibleGeminiKey('short-key')).toBe(false);
    expect(plausibleGeminiKey('12345678 12345678')).toBe(false);
    expect(plausibleGeminiKey('   ')).toBe(false);
  });

  it('validates and generates with the selected model', async () => {
    const fetchFn = vi.fn<FetchFn>(async () =>
      res(200, { candidates: [{ content: { parts: [{ text: 'ok' }] } }] }));
    await validateGeminiKey('k', 'gemini-helium', fetchFn);
    expect(fetchFn.mock.calls[0][0]).toContain('/models/gemini-helium');
    await geminiGenerate('k', 'p', 'gemini-3.8-flash', fetchFn);
    expect(fetchFn.mock.calls[1][0]).toContain('/models/gemini-3.8-flash:generateContent');
    await geminiGenerate('k', 'p', 'gemini-removed', fetchFn);
    expect(fetchFn.mock.calls[2][0]).toContain(`/models/${RECOMMENDED_GEMINI_MODEL.id}:generateContent`);
  });

  it('blocked and empty replies are plain errors', () => {
    expect(() => geminiReplyText({ promptFeedback: { blockReason: 'SAFETY' } })).toThrowError(AiError);
    try { geminiReplyText({ candidates: [] }); } catch (e) { expect((e as AiError).kind).toBe('empty'); }
  });
});

describe('ollama transport', () => {
  it('normalizes the address as typed', () => {
    expect(normalizeOllamaAddress('localhost:11434')).toBe('http://localhost:11434');
    expect(normalizeOllamaAddress(' http://localhost:11434/ ')).toBe('http://localhost:11434');
    expect(normalizeOllamaAddress('')).toBe('http://localhost:11434');
  });

  it('lists models from /api/tags', async () => {
    const fetchFn = vi.fn<FetchFn>(async () => res(200, { models: [{ name: 'qwen3.8:latest' }, { name: 'llama3.1:8b' }] }));
    await expect(ollamaListModels('http://localhost:11434', fetchFn)).resolves.toEqual(['qwen3.8:latest', 'llama3.1:8b']);
    expect(fetchFn.mock.calls[0][0]).toBe('http://localhost:11434/api/tags');
    expect(ollamaModelNames({})).toEqual([]);
  });

  it('chats without streaming and reads message content', async () => {
    const fetchFn = vi.fn<FetchFn>(async () => res(200, { message: { role: 'assistant', content: 'local draft' } }));
    await expect(ollamaGenerate('http://localhost:11434', 'm:1', 'the prompt', fetchFn)).resolves.toBe('local draft');
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('http://localhost:11434/api/chat');
    expect(JSON.parse(init?.body as string)).toEqual({ model: 'm:1', stream: false, messages: [{ role: 'user', content: 'the prompt' }] });
    expect(ollamaRequestBody('m', 'p')).toContain('"stream":false');
  });

  it('unreachable and missing-model errors are plain', async () => {
    const down = vi.fn<FetchFn>(async () => { throw new TypeError('Failed to fetch'); });
    await expect(ollamaListModels('http://localhost:11434', down)).rejects.toMatchObject({ kind: 'network' });
    const missing = vi.fn<FetchFn>(async () => res(404, { error: 'model not found' }));
    await expect(ollamaGenerate('http://localhost:11434', 'gone:1', 'p', missing)).rejects.toMatchObject({ kind: 'model' });
    try { ollamaReplyText({ message: { content: ' ' } }); } catch (e) { expect((e as AiError).kind).toBe('empty'); }
  });
});
