import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AssistantReplyDto } from '@smp/shared';
import { api, errorMessage } from '../services/api';

interface Msg {
  role: 'user' | 'bot';
  text: string;
  reply?: AssistantReplyDto;
  error?: boolean;
}

export const ASSISTANT_SUGGESTIONS = [
  'Как выгоднее закупить мою корзину?',
  'Какие товары сейчас дороже обычного?',
  'Почему система выбрала этого поставщика?',
  'Как уменьшить стоимость доставки?',
  'Какие предложения стоит проверить?',
  'Какие товары могут потребоваться в большем количестве?',
  'Стоит ли присоединиться к совместной закупке?',
];

/** Chat with the procurement assistant. Answers are built from BarakaAI data and optimizer results. */
export function AssistantChat({ runId, onNavigate }: { runId?: string; onNavigate?: () => void }) {
  const status = useQuery({ queryKey: ['assistant', 'status'], queryFn: api.assistant.status, staleTime: Infinity });
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const chat = useMutation({
    mutationFn: (m: string) => api.assistant.chat(m, runId),
    onSuccess: (reply) => setMessages((m) => [...m, { role: 'bot', text: reply.answer, reply }]),
    onError: (e) => setMessages((m) => [...m, { role: 'bot', text: errorMessage(e), error: true }]),
  });

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, chat.isPending]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t || chat.isPending) return;
    setMessages((m) => [...m, { role: 'user', text: t }]);
    setInput('');
    chat.mutate(t);
  };

  return (
    <div className="flex h-full flex-col">
      <p className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
        {status.data?.note ?? 'Отвечаю только на основе данных каталога, предложений и ваших расчётов.'}
      </p>

      <div className="flex-1 space-y-3">
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="text-sm text-muted">Спросите, например:</p>
            {ASSISTANT_SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="block w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-left text-sm hover:border-primary"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={clsx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div
              className={clsx(
                'max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm',
                m.role === 'user' ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md border border-line bg-surface',
                m.error && 'border-danger text-danger',
              )}
            >
              {m.text}
              {m.reply && m.reply.facts.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-line pt-2 text-xs">
                  {m.reply.facts.map((f, j) => (
                    <div key={j} className="flex justify-between gap-3">
                      <span className="text-muted">{f.label}</span>
                      <span className="tabular text-right">{f.value}</span>
                    </div>
                  ))}
                </div>
              )}
              {m.reply && m.reply.links.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.reply.links.map((l) => (
                    <Link key={l.to} to={l.to} onClick={onNavigate} className="rounded-lg bg-primary-soft px-2 py-1 text-xs font-medium text-primary">
                      {l.label} →
                    </Link>
                  ))}
                </div>
              )}
              {m.reply && (
                <p className="mt-1.5 text-[10px] text-muted">{m.reply.engine === 'gemini' ? 'Gemini · на основе расчётов BarakaAI' : 'По правилам · данные BarakaAI'}</p>
              )}
            </div>
          </div>
        ))}
        {chat.isPending && (
          <div className="flex">
            <div className="rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3 text-sm text-muted">Смотрю данные…</div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {messages.length > 0 && (
        <div className="scrollbar-none -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1">
          {ASSISTANT_SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => send(s)} className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-xs">
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="mt-2 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={500}
          placeholder="Задайте вопрос о закупке"
          aria-label="Вопрос помощнику"
          className="h-11 flex-1 rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-primary"
        />
        <button
          type="submit"
          aria-label="Отправить"
          disabled={!input.trim() || chat.isPending}
          className="flex size-11 items-center justify-center rounded-xl bg-primary text-white disabled:opacity-50"
        >
          <Send className="size-5" />
        </button>
      </form>
    </div>
  );
}
