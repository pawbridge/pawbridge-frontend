import type { HealthExpression } from '../../api/animals.api';
import InfoIcon from '../../assets/icons/material-symbols/info.svg?react';
import ChevronRightIcon from '../../assets/icons/material-symbols/chevron_right.svg?react';

interface HealthNoteChipsProps {
  expressions: HealthExpression[];
  openText: string | null;
  onOpen: (text: string) => void;
}

// 공고에 적힌 건강 표현을 글자 그대로 버튼으로 보여 준다(Figma 106 v1.3).
export default function HealthNoteChips({ expressions, openText, onOpen }: HealthNoteChipsProps) {
  if (!expressions.length) return null;
  return (
    <div className="mt-4">
      <p className="text-[13px] leading-5 text-brand-muted dark:text-gray-300">공고에 적힌 건강 표현이에요. 눌러서 뜻을 볼 수 있어요.</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {expressions.map(({ text }) => {
          const open = text === openText;
          return <li key={text} className="min-w-0">
            <button type="button" data-log="health_note" aria-haspopup="dialog" aria-expanded={open} onClick={() => onOpen(text)}
              className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full py-2 pl-3 pr-2.5 text-left text-sm transition-colors sm:min-h-9 sm:py-1.5 ${open ? 'bg-brand-selected font-bold text-brand-selected-ink hover:bg-brand-selected-hover' : 'bg-brand-soft font-medium text-brand-ink hover:bg-brand-selected dark:text-gray-200'}`}>
              <InfoIcon aria-hidden="true" className="icon shrink-0 text-[18px] text-brand-accent" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
              <ChevronRightIcon aria-hidden="true" className="icon shrink-0 text-[18px] text-brand-muted" />
            </button>
          </li>;
        })}
      </ul>
    </div>
  );
}
