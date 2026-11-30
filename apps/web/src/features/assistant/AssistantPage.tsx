import { Bot } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { AssistantChat } from '../../components/AssistantChat';

export function AssistantPage() {
  const [params] = useSearchParams();
  return (
    <div className="mx-auto flex min-h-[calc(var(--app-height)-220px)] max-w-2xl flex-col">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex size-9 items-center justify-center rounded-full bg-primary text-white">
          <Bot className="size-5" />
        </div>
        <h1 className="font-semibold">Помощник по закупкам</h1>
      </div>
      <AssistantChat runId={params.get('run') ?? undefined} />
    </div>
  );
}
