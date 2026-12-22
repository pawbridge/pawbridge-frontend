import { useEffect, useId, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { HealthExpression, HealthNote } from '../../api/animals.api';
import { buttonClass } from '../../lib/button';
import CheckCircleIcon from '../../assets/icons/material-symbols/check_circle.svg?react';
import CloseIcon from '../../assets/icons/material-symbols/close.svg?react';
import InfoIcon from '../../assets/icons/material-symbols/info.svg?react';

interface HealthNotePanelProps {
  expression: HealthExpression;
  telephone?: string | null;
  onClose: () => void;
}

const FIRST_SENTENCES = 2;
const CLOSE_DRAG_DISTANCE = 100;
// Tailwind sm과 같은 폭. 이보다 좁으면 아래에서 올라오는 창으로 띄운다.
const WIDE_SCREEN = '(min-width: 640px)';

// 넓은 화면은 포우 AI와 같은 자리의 오른쪽 패널이라 뒤 화면을 계속 쓸 수 있고,
// 좁은 화면은 뒤를 어둡게 덮는 창이다(Figma 106 v1.3).
export default function HealthNotePanel({ expression, telephone, onClose }: HealthNotePanelProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_SCREEN).matches);
  const dragStart = useRef<number | null>(null);
  const [dragDistance, setDragDistance] = useState(0);

  useEffect(() => {
    const media = window.matchMedia(WIDE_SCREEN);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const overflow = document.body.style.overflow;
    if (wide) dialog.show();
    else {
      dialog.showModal();
      document.body.style.overflow = 'hidden';
    }
    return () => { dialog.close(); document.body.style.overflow = overflow; };
  }, [wide]);

  // 창을 연 채 다른 표현을 누르면 새 풀이의 처음부터 보인다.
  useEffect(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && !dialogRef.current?.contains(active) && active !== document.body) openerRef.current = active;
    dialogRef.current?.querySelector('[data-panel-scroll]')?.scrollTo({ top: 0 });
    dialogRef.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [expression.text]);

  useEffect(() => () => openerRef.current?.focus({ preventScroll: true }), []);

  // 넓은 화면의 창은 뒤 화면도 쓸 수 있어 브라우저가 Escape를 처리해 주지 않는다.
  useEffect(() => {
    if (!wide) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [wide, onClose]);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = event.clientY;
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current !== null) setDragDistance(Math.max(event.clientY - dragStart.current, 0));
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null) return;
    const distance = event.type === 'pointerup' ? event.clientY - dragStart.current : 0;
    dragStart.current = null;
    setDragDistance(0);
    if (distance > CLOSE_DRAG_DISTANCE) onClose();
  };

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }}
      style={dragDistance ? { transform: `translateY(${dragDistance}px)` } : undefined}
      className="fixed inset-x-0 bottom-0 top-auto z-[45] m-0 max-h-[calc(100dvh-7.75rem)] w-full max-w-none flex-col overflow-hidden rounded-t-[20px] border-0 bg-white p-0 text-brand-ink backdrop:bg-black/40 open:flex sm:left-auto sm:right-0 sm:top-16 sm:h-auto sm:max-h-none sm:w-[440px] sm:rounded-none sm:border-l sm:border-brand-border sm:shadow-[-8px_0_24px_rgba(0,0,0,0.08)] dark:bg-card-dark dark:text-text-dark">
      <div data-sheet-handle onPointerDown={startDrag} onPointerMove={drag} onPointerUp={endDrag} onPointerCancel={endDrag}
        className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center sm:hidden">
        <span className="h-1 w-10 rounded-full bg-brand-border" />
      </div>
      <header className="flex shrink-0 items-center gap-3 border-b border-brand-border pb-4 pl-6 pr-3 pt-2 sm:pt-5">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-5 text-brand-muted dark:text-gray-300">공고에 적힌 표현 풀이</p>
          <h2 id={titleId} className="text-[22px] font-bold leading-[30px] [overflow-wrap:anywhere]">{expression.text}</h2>
        </div>
        <button type="button" aria-label="풀이 닫기" onClick={onClose}
          className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-stone-800">
          <CloseIcon aria-hidden="true" className="icon text-[24px]" />
        </button>
      </header>
      <div data-panel-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-6">
        <div className="space-y-10">
          {expression.notes.map(note => <NoteBody key={`${expression.text}-${note.id}`} note={note} showTitle={expression.notes.length > 1} />)}
        </div>
        {telephone && <a href={telephone} className={buttonClass({ variant: 'secondary', size: 'medium', className: 'mt-6 w-full' })}>보호소에 전화로 물어보기</a>}
        <div className="mt-6 text-xs leading-[18px] text-brand-muted dark:text-gray-300">
          <p>진찰 결과가 아닌 일반 정보예요. 공고는 입소 때 쓴 글이라 지금 상태와 다를 수 있어요.</p>
          <Sources notes={expression.notes} />
        </div>
      </div>
    </dialog>
  );
}

function NoteBody({ note, showTitle }: { note: HealthNote; showTitle: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const Heading = showTitle ? 'h4' : 'h3';
  const restCount = note.summary.length - FIRST_SENTENCES;
  const sentences = expanded ? note.summary : note.summary.slice(0, FIRST_SENTENCES);
  return (
    <section className="space-y-6">
      <div>
        {showTitle && <h3 className="mb-2 text-base font-bold leading-6">{note.title}</h3>}
        <div className="space-y-2 text-[15px] leading-[26px]">
          {sentences.map(sentence => <p key={sentence}>{sentence}</p>)}
        </div>
        {restCount > 0 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}
          className="-mb-2.5 inline-flex min-h-11 items-center text-sm font-medium text-brand-accent hover:underline">
          {expanded ? '설명 접기' : `설명 ${restCount}개 더 읽기`}
        </button>}
      </div>
      {note.cautions.length > 0 && <div className="rounded-xl bg-brand-soft p-4">
        <Heading className="flex items-center gap-2 text-[15px] font-bold leading-[22px]">
          <InfoIcon aria-hidden="true" className="icon shrink-0 text-[18px] text-brand-accent" />입양 전에 알아 둘 점
        </Heading>
        <div className="mt-2 space-y-2 text-sm leading-[23px]">
          {note.cautions.map(caution => <p key={caution}>{caution}</p>)}
        </div>
      </div>}
      {note.askShelter.length > 0 && <div>
        <Heading className="text-[15px] font-bold leading-[22px]">보호소에 물어볼 것</Heading>
        <ul className="mt-2.5 space-y-2.5">
          {note.askShelter.map(item => <li key={item} className="flex items-start gap-2.5 text-sm leading-[22px]">
            <CheckCircleIcon aria-hidden="true" className="icon mt-px shrink-0 text-[20px] text-brand-accent" /><span className="min-w-0">{item}</span>
          </li>)}
        </ul>
      </div>}
    </section>
  );
}

// 같은 자료는 한 번만 적고, 한 기관의 자료가 여럿이면 제목까지 적어 구분한다.
function Sources({ notes }: { notes: HealthNote[] }) {
  const sources = [...new Map(notes.flatMap(note => note.sources).map(source => [source.url, source])).values()];
  if (!sources.length) return null;
  return (
    <p className="mt-1">
      출처 {sources.map((source, index) => <span key={source.url}>
        {index > 0 && ' · '}
        <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 [overflow-wrap:anywhere]">
          {sources.filter(({ org }) => org === source.org).length > 1 ? `${source.org} ${source.title}` : source.org}
        </a>
      </span>)}
    </p>
  );
}
