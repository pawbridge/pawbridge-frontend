import { useEffect } from 'react';
import { DayPicker, type Matcher } from 'react-day-picker';
import { ko } from 'react-day-picker/locale/ko';
import ChevronLeftIcon from '../../assets/icons/material-symbols/chevron_left.svg?react';
import ChevronRightIcon from '../../assets/icons/material-symbols/chevron_right.svg?react';

export interface DateCalendarProps {
  value: string;
  onPick: (value: string) => void;
  today: string;
  min?: string;
  max?: string;
  range?: { from: string; to: string };
  onReady: () => void;
}

// 저장값은 시간대가 없는 날짜다. 기기 시간대의 0시로만 다뤄 하루가 밀리지 않게 한다.
const toDate = (value: string) => { const [year, month, day] = value.split('-').map(Number); return new Date(year, month - 1, day); };
const toValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const navButton = 'flex h-11 w-11 items-center justify-center rounded-lg text-2xl hover:bg-brand-soft aria-disabled:cursor-not-allowed aria-disabled:opacity-35 aria-disabled:hover:bg-transparent';
// 하루 칸은 44px 높이로 눌리고, 고른 기간은 36px 띠, 고른 날은 36px 원으로 그린다.
const band = 'before:absolute before:inset-y-1 before:bg-brand-selected';
const circle = 'after:absolute after:left-1/2 after:top-1 after:h-9 after:w-9 after:-translate-x-1/2 after:rounded-full';

// DateField가 달력을 열 때만 내려받는 한 달 달력.
export default function DateCalendar({ value, onPick, today, min, max, range, onReady }: DateCalendarProps) {
  useEffect(() => { onReady(); }, [onReady]);
  const disabled: Matcher[] = [...(min ? [{ before: toDate(min) }] : []), ...(max ? [{ after: toDate(max) }] : [])];
  const shown = range && range.from && range.to && range.from < range.to ? range : undefined;
  const selected = value ? toDate(value) : undefined;
  return <DayPicker mode="single" required locale={ko} navLayout="around"
    selected={selected} onSelect={date => onPick(toValue(date))} today={toDate(today)}
    defaultMonth={toDate(value || max || today)} startMonth={min ? toDate(min) : undefined} endMonth={max ? toDate(max) : undefined} disabled={disabled}
    formatters={{ formatCaption: date => `${date.getFullYear()}년 ${date.getMonth() + 1}월` }}
    modifiers={shown ? { rangeStart: toDate(shown.from), rangeEnd: toDate(shown.to), inRange: { after: toDate(shown.from), before: toDate(shown.to) } } : undefined}
    modifiersClassNames={{ rangeStart: `${band} before:left-1/2 before:right-0 ${circle} after:bg-brand-selected`, rangeEnd: `${band} before:left-0 before:right-1/2 ${circle} after:bg-brand-selected`, inRange: `${band} before:inset-x-0` }}
    components={{ Chevron: ({ orientation }) => orientation === 'left' ? <ChevronLeftIcon aria-hidden="true" className="fill-current" /> : <ChevronRightIcon aria-hidden="true" className="fill-current" /> }}
    classNames={{
      month: 'grid grid-cols-[44px_1fr_44px] items-center gap-y-1',
      month_caption: 'text-center text-base font-medium leading-6',
      button_previous: navButton, button_next: navButton,
      month_grid: 'col-span-3 w-full table-fixed border-collapse',
      weekday: 'h-6 text-xs font-normal text-brand-muted',
      day: 'relative p-0',
      day_button: 'relative z-10 h-11 w-full rounded-lg text-center text-sm disabled:cursor-not-allowed disabled:text-brand-disabled-ink',
      outside: 'invisible', // 앞뒤 달의 빈 칸에는 기간 띠를 칠하지 않는다
      today: `${circle} after:border after:border-brand-accent`,
      selected: `${circle} font-bold text-brand-contrast after:!bg-brand`,
    }} />;
}
