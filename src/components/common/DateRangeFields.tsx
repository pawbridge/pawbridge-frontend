import { koreaToday } from '../../lib/shelterDiscovery';
import DateField, { type DateFieldLook } from './DateField';

interface DateRangeFieldsProps extends DateFieldLook {
  labels?: [string, string];
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
}

// 시작일과 종료일 두 칸. 달력에서는 오늘 이후와 순서가 어긋나는 날을 못 고른다. 두 칸의 배치는 쓰는 화면이 정한다.
export default function DateRangeFields({ labels = ['시작일', '종료일'], from, to, onChange, ...look }: DateRangeFieldsProps) {
  const today = koreaToday(), range = { from, to };
  return <>
    <DateField {...look} label={labels[0]} value={from} onChange={next => onChange({ from: next, to })} max={to && to < today ? to : today} range={range} />
    <DateField {...look} label={labels[1]} value={to} onChange={next => onChange({ from, to: next })} min={from || undefined} max={today} range={range} />
  </>;
}
