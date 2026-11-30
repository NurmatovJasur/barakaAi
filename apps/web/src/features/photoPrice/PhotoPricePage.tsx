import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Camera, CheckCircle2, ImageUp, Info, ScanText, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import clsx from 'clsx';
import { productLabel } from '@smp/shared';
import { Badge, Button, Card, EmptyState, ErrorState, ListSkeleton, SectionTitle, Skeleton } from '../../components/ui';
import { errorMessage } from '../../services/api';
import { toast } from '../../stores/toast';
import { date, pricePerUnit, unitLabel } from '../../utils/format';
import { photoPriceApi, prepareImage, type ImageMime, type RecognitionResult } from './api';

const OBS_KEY = ['photo-price', 'observations'] as const;
const inputCls = 'h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm disabled:bg-surface-2 disabled:text-muted';

interface Photo {
  base64: string;
  mimeType: ImageMime;
  previewUrl: string;
  bytes: number;
  fileName: string;
}

export function PhotoPricePage() {
  const qc = useQueryClient();
  const ids = { product: useId(), price: useId(), unit: useId(), currency: useId(), note: useId(), file: useId() };

  const status = useQuery({ queryKey: ['photo-price', 'status'], queryFn: photoPriceApi.status, staleTime: 60_000 });
  const products = useQuery({ queryKey: ['photo-price', 'products'], queryFn: photoPriceApi.products, staleTime: 5 * 60_000 });
  const observations = useQuery({ queryKey: OBS_KEY, queryFn: photoPriceApi.observations });

  const [photo, setPhoto] = useState<Photo | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [result, setResult] = useState<RecognitionResult | null>(null);
  const [recognizeError, setRecognizeError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Form state
  const [productId, setProductId] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('UZS');
  const [note, setNote] = useState('');
  const [source, setSource] = useState<'photo' | 'manual'>('manual');
  const [formHint, setFormHint] = useState<string | null>(null);

  // Free the object URL of the preview when replaced or on unmount
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.previewUrl); }, [photo]);

  const productList = useMemo(
    () => [...(products.data?.items ?? [])].sort((a, b) => productLabel(a.name).localeCompare(productLabel(b.name), 'ru')),
    [products.data],
  );
  const selected = productList.find((p) => p.id === productId) ?? null;
  const aiAvailable = status.data?.available === true;

  async function onFile(file: File | undefined) {
    if (!file) return;
    setRecognizeError(null);
    setResult(null);
    setPreparing(true);
    try {
      const prepared = await prepareImage(file);
      setPhoto({ ...prepared, fileName: file.name });
    } catch (e) {
      setPhoto(null);
      toast.error((e as Error).message);
    } finally {
      setPreparing(false);
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    void onFile(e.dataTransfer.files?.[0]);
  }

  function clearPhoto() {
    setPhoto(null);
    setResult(null);
    setRecognizeError(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  const recognize = useMutation({
    mutationFn: (p: Photo) => photoPriceApi.recognize(p.base64, p.mimeType),
    onMutate: () => {
      setRecognizeError(null);
      setResult(null);
    },
    onSuccess: (r) => {
      setResult(r);
      setSource('photo');
      setProductId(r.matchedProduct?.id ?? '');
      setPrice(r.price != null ? String(r.price) : '');
      setCurrency(r.currency ?? 'UZS');
      setFormHint(
        !r.matchedProduct || r.price == null
          ? 'Не все поля распознаны — заполните недостающие вручную и проверьте значения.'
          : 'Проверьте распознанные значения перед сохранением.',
      );
    },
    onError: (e) => {
      setRecognizeError(errorMessage(e));
      setSource('manual');
      setFormHint('Распознать не удалось — заполните форму вручную.');
    },
  });

  function fillDemo() {
    const sugar = productList.find((p) => p.name.toLowerCase() === 'sugar' || productLabel(p.name).toLowerCase() === 'сахар');
    setProductId(sugar?.id ?? '');
    setPrice('12500');
    setCurrency('UZS');
    setNote('');
    setSource('manual');
    setResult(null);
    setFormHint(
      sugar
        ? 'Форма заполнена примером (DEMO). Это не реальная цена — измените данные перед сохранением.'
        : 'Форма заполнена примером (DEMO), но «Сахар» не найден в каталоге — выберите товар вручную.',
    );
  }

  const save = useMutation({
    mutationFn: photoPriceApi.create,
    onSuccess: (o) => {
      toast.success(`Сохранено: ${o.productName} — ${pricePerUnit(o.price, o.unit)}`);
      qc.invalidateQueries({ queryKey: OBS_KEY });
      setPrice('');
      setNote('');
      setFormHint(null);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: photoPriceApi.remove,
    onSuccess: () => {
      toast.success('Запись удалена');
      qc.invalidateQueries({ queryKey: OBS_KEY });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const priceNum = Number(price.replace(/\s/g, '').replace(',', '.'));
  const priceValid = price.trim() !== '' && Number.isFinite(priceNum) && priceNum > 0;
  const currencyOk = currency.trim().toUpperCase() === 'UZS';
  const canSave = Boolean(selected) && priceValid && currencyOk && !save.isPending;
  const unitMismatch = result?.unit && selected && result.unit !== selected.unit;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selected || !canSave) return;
    save.mutate({
      productId: selected.id,
      price: priceNum,
      unit: selected.unit,
      currency: 'UZS',
      source,
      note: note.trim() || undefined,
    });
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-1 text-2xl font-bold">Фото ценника → цена</h1>
      <p className="mb-3 text-sm text-muted">
        Сфотографируйте ценник на базаре или у поставщика — BarakaAI попробует прочитать товар, цену и единицу. Вы проверяете
        результат и сохраняете цену в Live Price Board, чтобы сравнивать её с предложениями поставщиков.
      </p>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
        {status.isPending ? (
          <Skeleton className="h-5 w-64" />
        ) : status.isError ? (
          <Badge tone="danger">Не удалось проверить статус AI: {errorMessage(status.error)}</Badge>
        ) : aiAvailable ? (
          <Badge tone="success">
            <CheckCircle2 className="size-3" /> AI-распознавание доступно (Gemini)
          </Badge>
        ) : (
          <Badge tone="warning">
            <AlertTriangle className="size-3" /> Gemini не подключён — можно ввести данные вручную
          </Badge>
        )}
        <span className="inline-flex items-center gap-1 text-xs text-muted">
          <ShieldCheck className="size-3.5" /> Фото не сохраняется: обрабатывается только в памяти
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Upload */}
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">1. Фото ценника</h2>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={clsx(
              'relative flex min-h-48 flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition',
              dragOver ? 'border-primary bg-primary-soft' : 'border-line bg-surface-2',
            )}
          >
            {preparing ? (
              <p className="text-sm text-muted" role="status">
                Сжимаем фото…
              </p>
            ) : photo ? (
              <>
                <img src={photo.previewUrl} alt="Предпросмотр ценника" className="max-h-64 rounded-lg object-contain" />
                <p className="mt-2 text-xs text-muted">
                  {photo.fileName} · {(photo.bytes / 1024).toFixed(0)} КБ после сжатия
                </p>
                <button
                  type="button"
                  onClick={clearPhoto}
                  aria-label="Убрать фото"
                  className="absolute right-2 top-2 rounded-full bg-surface p-1 text-muted shadow"
                >
                  <X className="size-4" />
                </button>
              </>
            ) : (
              <>
                <ImageUp className="mb-2 size-8 text-muted" aria-hidden />
                <p className="text-sm font-medium">Перетащите фото сюда</p>
                <p className="text-xs text-muted">или выберите файл / сделайте снимок</p>
              </>
            )}
          </div>
          <label htmlFor={ids.file} className="sr-only">
            Выбрать фото ценника
          </label>
          <input
            id={ids.file}
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="secondary" type="button" onClick={() => fileRef.current?.click()}>
              <Camera className="size-4" /> {photo ? 'Другое фото' : 'Выбрать фото'}
            </Button>
            <Button
              type="button"
              disabled={!photo || !aiAvailable || preparing}
              loading={recognize.isPending}
              onClick={() => photo && recognize.mutate(photo)}
            >
              <ScanText className="size-4" /> Распознать
            </Button>
          </div>
          {!aiAvailable && !status.isPending && (
            <p className="mt-2 text-xs text-muted">
              Кнопка «Распознать» недоступна: на сервере не подключён Gemini (GEMINI_API_KEY). Заполните форму справа вручную.
            </p>
          )}
          {recognize.isPending && (
            <p className="mt-2 text-xs text-muted" role="status">
              Gemini читает ценник, обычно это до 20 секунд…
            </p>
          )}
          {recognizeError && (
            <div role="alert" className="mt-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
              {recognizeError}
            </div>
          )}
          {result && (
            <div className="mt-3 rounded-lg bg-surface-2 p-3 text-xs" aria-live="polite">
              <p className="mb-1 font-semibold">Что прочитал Gemini ({result.model}):</p>
              <ul className="space-y-0.5 text-muted">
                <li>Товар: {result.productName ?? 'не распознан'}</li>
                <li>Цена: {result.price ?? 'не распознана'}</li>
                <li>Валюта: {result.currency ?? 'не указана'}</li>
                <li>Единица: {result.unit ? unitLabel(result.unit) : 'не распознана'}</li>
                {result.rawText && <li className="line-clamp-3">Текст: {result.rawText}</li>}
              </ul>
              {result.notes.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-warning">
                  {result.notes.map((n) => (
                    <li key={n}>• {n}</li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-muted">Оценка уверенности не показывается: Gemini не даёт надёжной вероятности. Проверьте данные.</p>
            </div>
          )}
        </Card>

        {/* Editable form */}
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">2. Проверьте и сохраните</h2>
          {formHint && (
            <p className="mb-3 flex gap-1.5 rounded-lg bg-primary-soft p-2 text-xs text-primary" role="status">
              <Info className="mt-0.5 size-3.5 shrink-0" /> {formHint}
            </p>
          )}
          <form onSubmit={onSubmit} className="space-y-3" noValidate>
            <div>
              <label htmlFor={ids.product} className="mb-1 block text-xs font-medium text-muted">
                Товар
              </label>
              {products.isPending ? (
                <Skeleton className="h-10 w-full" />
              ) : products.isError ? (
                <p className="text-sm text-danger" role="alert">
                  Каталог не загрузился: {errorMessage(products.error)}{' '}
                  <button type="button" className="underline" onClick={() => products.refetch()}>
                    Повторить
                  </button>
                </p>
              ) : (
                <select id={ids.product} className={inputCls} value={productId} onChange={(e) => setProductId(e.target.value)}>
                  <option value="">— выберите товар —</option>
                  {productList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {productLabel(p.name)} ({unitLabel(p.unit)})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <div>
                <label htmlFor={ids.price} className="mb-1 block text-xs font-medium text-muted">
                  Цена за единицу
                </label>
                <input
                  id={ids.price}
                  inputMode="decimal"
                  className={inputCls}
                  placeholder="например, 12500"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  aria-invalid={price !== '' && !priceValid}
                />
              </div>
              <div className="w-24">
                <label htmlFor={ids.unit} className="mb-1 block text-xs font-medium text-muted">
                  Единица
                </label>
                <input id={ids.unit} className={inputCls} value={selected ? unitLabel(selected.unit) : '—'} disabled readOnly />
              </div>
            </div>
            {price !== '' && !priceValid && <p className="text-xs text-danger">Цена должна быть числом больше 0.</p>}
            {selected && <p className="text-xs text-muted">Единица берётся из каталога: цена указывается за 1 {unitLabel(selected.unit)}.</p>}
            {unitMismatch && (
              <p className="text-xs text-warning">
                На ценнике единица «{unitLabel(result!.unit!)}», а в каталоге «{unitLabel(selected!.unit)}». Пересчитайте цену за{' '}
                {unitLabel(selected!.unit)}.
              </p>
            )}
            <div>
              <label htmlFor={ids.currency} className="mb-1 block text-xs font-medium text-muted">
                Валюта
              </label>
              <input
                id={ids.currency}
                className={inputCls}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                aria-invalid={!currencyOk}
              />
              {!currencyOk && (
                <p className="mt-1 text-xs text-danger">Live Price Board принимает только сумы (UZS). Переведите цену в сумы.</p>
              )}
            </div>
            <div>
              <label htmlFor={ids.note} className="mb-1 block text-xs font-medium text-muted">
                Комментарий (необязательно)
              </label>
              <input
                id={ids.note}
                className={inputCls}
                maxLength={500}
                placeholder="Где видели цену, например: Чорсу, ряд 3"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <Badge tone={source === 'photo' ? 'primary' : 'neutral'}>{source === 'photo' ? 'Источник: фото' : 'Источник: вручную'}</Badge>
              <Button type="submit" disabled={!canSave} loading={save.isPending}>
                <Upload className="size-4" /> Сохранить в Live Price Board
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Static demo example */}
      <Card className="mt-4 border-dashed p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Badge tone="warning">ПРИМЕР (DEMO)</Badge>
            <p className="mt-2 text-sm text-muted">Так выглядит результат распознавания. Это иллюстрация, а не реальная цена.</p>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted">Товар</dt>
                <dd className="font-medium">Сахар</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Цена</dt>
                <dd className="tabular font-medium">12 500</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Валюта</dt>
                <dd className="font-medium">UZS</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Единица</dt>
                <dd className="font-medium">кг</dd>
              </div>
            </dl>
          </div>
          <Button variant="secondary" size="sm" type="button" onClick={fillDemo} disabled={products.isPending}>
            Заполнить форму примером
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted">Кнопка только заполняет форму — ничего не сохраняется автоматически.</p>
      </Card>

      <SectionTitle>Цены с рынков и ваши сохранённые</SectionTitle>
      {observations.isPending ? (
        <ListSkeleton rows={3} />
      ) : observations.isError ? (
        <ErrorState error={observations.error} onRetry={() => observations.refetch()} />
      ) : observations.data.length === 0 ? (
        <Card>
          <EmptyState title="Пока нет сохранённых цен" text="Распознайте ценник или введите цену вручную — она появится здесь." />
        </Card>
      ) : (
        <ul className="space-y-2">
          {observations.data.map((o) => (
            <li key={o.id}>
              <Card className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{o.productName}</p>
                  <p className="text-xs text-muted">
                    {date(o.observedAt)} · {o.source === 'photo' ? 'по фото' : o.source === 'market' ? 'ценник на рынке' : 'вручную'}
                    {o.note ? ` · ${o.note}` : ''}
                  </p>
                </div>
                <div className="tabular text-right font-semibold">{pricePerUnit(o.price, o.unit)}</div>
                {!o.isDemo && (
                <button
                  type="button"
                  aria-label={`Удалить цену для ${o.productName}`}
                  className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-50"
                  disabled={remove.isPending && remove.variables === o.id}
                  onClick={() => remove.mutate(o.id)}
                >
                  <Trash2 className="size-4" />
                </button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
