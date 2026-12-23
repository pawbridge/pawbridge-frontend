import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import CalendarIcon from '../../assets/icons/material-symbols/calendar_today.svg?react';
import { formatDateText, parseDateText } from '../../lib/dateField';
import { koreaToday } from '../../lib/shelterDiscovery';
import { importInPlace } from '../../lib/staleChunkReload';
import ErrorBoundary from './ErrorBoundary';

const DateCalendar = lazy(() => importInPlace(() => import('./DateCalendar')));

export interface DateFieldLook {
  size?: 'medium' | 'large'; // 주변 칸 높이에 맞춘다. 44px, 48px
  inline?: boolean; // 대화창 안에서 쓴다. 달력을 띄우지 않고 칸 아래에 펼친다. 부모가 sm부터 두 칸 grid여야 하고, 달력은 그 두 칸 아래를 채운다
  labelClassName?: string;
  errorId?: string; // 이 칸이 잘못됐다고 알리는 문구의 id. 없으면 잘못이 없는 것
}

interface DateFieldProps extends DateFieldLook {
  label: string;
  mark?: ReactNode; // 이름 뒤에 붙는 필수 표시
  required?: boolean;
  value: string; // 'YYYY-MM-DD', 없거나 다 쓰지 않았으면 ''
  onChange: (value: string, unreadable: boolean) => void; // unreadable: 칸에 글은 있는데 날짜로 읽을 수 없다. 이때 value는 ''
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
export default function DateField({ label, mark, required, value, onChange, min, max, range, size = 'medium', inline = false, labelClassName, errorId }: DateFieldProps) {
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
    // 펼친 달력은 닫히면 아래 칸과 버튼이 올라온다. 누르는 중에 닫으면 헛눌리므로 다 누른 뒤(click)나 키보드로 나간 뒤(keyup)에 닫는다.
    const leaveEvents = inline ? ['click', 'keyup'] : ['pointerdown', 'focusin'];
    const leave = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key !== 'Escape') return; event.preventDefault(); event.stopPropagation(); setOpen(false); input.current?.focus(); };
    leaveEvents.forEach(name => document.addEventListener(name, leave)); document.addEventListener('keydown', escape, true);
    return () => { leaveEvents.forEach(name => document.removeEventListener(name, leave)); document.removeEventListener('keydown', escape, true); };
  }, [open, inline]);

  const pick = (next: string) => { setText(formatDateText(next)); onChange(next, false); closeToField(); };
  // 달력이 그려지면 화면 안으로 보이게 하고, 버튼이나 아래 화살표로 열었으면 고른 날에 초점을 둔다.
  const onReady = useCallback(() => {
    popover.current?.scrollIntoView({ block: 'nearest' });
    if (open === 'calendar') popover.current?.querySelector<HTMLElement>('td button[tabindex="0"]')?.focus({ preventScroll: true });
  }, [open]);

  return <div ref={root} className={`min-w-0 text-sm ${inline ? 'sm:contents' : 'relative'}`}>
    <div>
      <label htmlFor={id} className={labelClassName}>{label}{mark && <> {mark}</>}</label>
      <div className="relative mt-2">
        <input ref={input} id={id} type="text" autoComplete="off" inputMode={touch ? 'none' : 'numeric'} placeholder="연도. 월. 일." required={required} value={shown} aria-invalid={!!errorId} aria-describedby={errorId}
          onClick={() => setOpen(current => current || 'field')}
          onChange={event => { const typed = event.target.value, next = parseDateText(typed); setText(typed); onChange(next, !next && !!typed.trim()); }}
          onBlur={() => { if (value) setText(formatDateText(value)); }}
          onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); setOpen('calendar'); } }}
          className={`block ${size === 'large' ? 'h-12' : 'h-11'} w-full rounded-lg bg-white pr-11 text-base text-brand-ink focus:border-brand-focus focus:ring-brand-focus dark:bg-gray-800 dark:text-gray-200 ${open ? 'border-brand-focus ring-1 ring-brand-focus' : 'border-brand-border'}`} />
        <button type="button" aria-label={`${label} 달력 ${open ? '닫기' : '열기'}`} aria-haspopup="dialog" aria-expanded={!!open}
          onClick={() => { if (open) closeToField(); else setOpen('calendar'); }}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-xl"><CalendarIcon aria-hidden="true" className="fill-current" /></button>
      </div>
    </div>
    {open && <div ref={popover} role="dialog" aria-label={`${label} 달력`}
      className={`${inline ? 'sm:col-span-2 sm:row-start-2 sm:mt-0' : 'absolute left-0 top-full z-30 shadow-xl sm:w-[340px]'} mt-2 w-full scroll-m-3 rounded-2xl border border-brand-border bg-white p-2 text-brand-ink dark:bg-card-dark dark:text-gray-200 sm:p-4`}>
      <ErrorBoundary fallback={<CalendarUnavailable onShow={allowTyping} />}>
        <Suspense fallback={<p role="status" className="flex h-[296px] items-center justify-center">달력을 불러오고 있어요.</p>}>
          <DateCalendar value={value} onPick={pick} today={koreaToday()} min={min} max={max} range={range} onReady={onReady} />
          <p className="mt-2 text-xs leading-[18px] text-brand-muted">날짜를 누르면 바로 들어가요.{!touch && ' 칸에 직접 써도 돼요.'}</p>
        </Suspense>
      </ErrorBoundary>
    </div>}
  </div>;
}
