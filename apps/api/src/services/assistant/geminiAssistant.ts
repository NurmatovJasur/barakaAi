import type { AssistantReplyDto, AssistantStatusDto } from '@smp/shared';
import type { AssistantContext, ProcurementAssistantService } from './assistant.types';

/**
 * Optional Gemini layer. Facts (prices, suppliers, totals) always come from the rule-based assistant,
 * which reads the database and optimizer results. Gemini only rephrases them into a friendlier answer and
 * is instructed not to add numbers. On any API error the factual rule-based answer is returned as is.
 */
export class GeminiAssistant implements ProcurementAssistantService {
  constructor(
    private readonly facts: ProcurementAssistantService,
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  status(): AssistantStatusDto {
    return {
      engine: this.apiKey ? 'gemini' : 'rule-based',
      llmConfigured: Boolean(this.apiKey),
      note: this.apiKey
        ? `Ответы формулирует Gemini (${this.model}) только на основе расчётов BarakaAI.`
        : 'Gemini не подключён: ответы строятся по правилам из данных BarakaAI.',
    };
  }

  async reply(message: string, ctx: AssistantContext): Promise<AssistantReplyDto> {
    const base = await this.facts.reply(message, ctx);
    if (!this.apiKey || base.intent === 'help') return base;

    const prompt =
      'Ты помощник по закупкам для владельца продуктового магазина в Ташкенте. ' +
      'Перескажи ответ ниже простым русским языком, 2–4 предложения. ' +
      'Используй ТОЛЬКО факты из ответа и списка фактов. Не добавляй новых цен, поставщиков, чисел или обещаний. ' +
      'Если данных недостаточно — так и скажи.\n\n' +
      `Вопрос: ${message}\n\nОтвет системы: ${base.answer}\n\nФакты:\n` +
      base.facts.map((f) => `- ${f.label}: ${f.value}`).join('\n');

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 400 },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
      if (!text) throw new Error('Gemini returned empty text');
      return { ...base, answer: text, engine: 'gemini' };
    } catch (e) {
      console.warn('Gemini unavailable, falling back to rule-based answer:', (e as Error).message);
      return base;
    }
  }
}
