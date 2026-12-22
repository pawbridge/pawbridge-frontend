import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import CalendarIcon from '../../assets/icons/material-symbols/calendar_today.svg?react';
import { formatDateText, parseDateText } from '../../lib/dateField';
import { koreaToday } from '../../lib/shelterDiscovery';
import { importInPlace } from '../../lib/staleChunkReload';
import ErrorBoundary from './ErrorBoundary';

const DateCalendar = lazy(() => importInPlace(() => import('./DateCalendar')));

interface DateFieldProps {
  label: string;
  value: string; // 'YYYY-MM-DD', 없거나 다 쓰지 않았으면 ''
  onChange: (value: string) => void;
  min?: string; // 이보다 앞선 날은 달력에서 못 고른다
  max?: string; // 이보다 뒤인 날은 달력에서 못 고른다
  range?: { from: string; to: string }; // 시작일·종료일 두 칸이 함께 쓰는 기간. 달력에 띠로 보여 준다
}

function CalendarUnavailable({ onShow }: { onShow: () => void }) {
  useEffect(() => { onShow(); }, [onShow]);
  return <p role="alert" className="p-3 leading-6">달력을 불러오지 못했어요. 칸에 날짜를 직접 써 주세요.</p>;
}

const isTouch = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;

// 공통 날짜 칸(Figma 109 B안). 칸을 누르면 바로 아래에 한 달 달력이 열리고, PC에서는 칸에 직접 써도 된다.
// 휴대폰은 글자판이 달력을 가리므로 글자판을 띄우지 않는다(inputMode none).
export default function DateField({ label, value, onChange, min, max, range }: DateFieldProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), popover = useRef<HTMLDivElement>(null);
  const [touch, setTouch] = useState(isTouch);
  const allowTyping = useCallback(() => setTouch(false), []); // 달력을 못 쓰면 휴대폰에서도 글자판을 띄운다
  const [open, setOpen] = useState<false | 'field' | 'calendar'>(false); // 연 뒤 초점이 있을 곳
  const [text, setText] = useState(() => formatDateText(value));
  const shown = parseDateText(text) === value ? text : formatDateText(value); // 밖에서 값이 바뀌면 그 값을 보여 준다

  const closeToField = () => { setOpen(false); input.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    // 바깥을 누르거나 초점이 바깥으로 나가면 닫고, Esc는 닫은 뒤 칸으로 돌아간다.
    const leave = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key !== 'Escape') return; event.preventDefault(); event.stopPropagation(); setOpen(false); input.current?.focus(); };
    document.addEventListener('pointerdown', leave); document.addEventListener('focusin', leave); document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('pointerdown', leave); document.removeEventListener('focusin', leave); document.removeEventListener('keydown', escape, true); };
  }, [open]);

  const pick = (next: string) => { setText(formatDateText(next)); onChange(next); closeToField(); };
  // 달력이 그려지면 화면 안으로 보이게 하고, 버튼이나 아래 화살표로 열었으면 고른 날에 초점을 둔다.
  const onReady = useCallback(() => {
    popover.current?.scrollIntoView({ block: 'nearest' });
    if (open === 'calendar') popover.current?.querySelector<HTMLElement>('td button[tabindex="0"]')?.focus({ preventScroll: true });
  }, [open]);

  return <div ref={root} className="relative min-w-0 text-sm">
    <label htmlFor={id}>{label}</label>
    <div className="relative mt-2">
      <input ref={input} id={id} type="text" autoComplete="off" inputMode={touch ? 'none' : 'numeric'} placeholder="연도. 월. 일." value={shown}
        onClick={() => setOpen(current => current || 'field')}
        onChange={event => { setText(event.target.value); onChange(parseDateText(event.target.value)); }}
        onBlur={() => { if (value) setText(formatDateText(value)); }}
        onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); setOpen('calendar'); } }}
        className={`block h-11 w-full rounded-lg bg-white pr-11 text-base text-brand-ink focus:border-brand-focus focus:ring-brand-focus dark:bg-gray-800 dark:text-gray-200 ${open ? 'border-brand-focus ring-1 ring-brand-focus' : 'border-brand-border'}`} />
      <button type="button" aria-label={`${label} 달력 ${open ? '닫기' : '열기'}`} aria-haspopup="dialog" aria-expanded={!!open}
        onClick={() => { if (open) closeToField(); else setOpen('calendar'); }}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-xl"><CalendarIcon aria-hidden="true" className="fill-current" /></button>
    </div>
    {open && <div ref={popover} role="dialog" aria-label={`${label} 달력`}
      className="absolute left-0 top-full z-30 mt-2 w-full scroll-m-3 rounded-2xl border border-brand-border bg-white p-2 text-brand-ink shadow-xl dark:bg-card-dark dark:text-gray-200 sm:w-[340px] sm:p-4">
      <ErrorBoundary fallback={<CalendarUnavailable onShow={allowTyping} />}>
        <Suspense fallback={<p role="status" className="flex h-[296px] items-center justify-center">달력을 불러오고 있어요.</p>}>
          <DateCalendar value={value} onPick={pick} today={koreaToday()} min={min} max={max} range={range} onReady={onReady} />
          <p className="mt-2 text-xs leading-[18px] text-brand-muted">날짜를 누르면 바로 들어가요.{!touch && ' 칸에 직접 써도 돼요.'}</p>
        </Suspense>
      </ErrorBoundary>
    </div>}
  </div>;
}
