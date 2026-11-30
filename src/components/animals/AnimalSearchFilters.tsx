import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAnimals } from '../../api/animals.api';
import type { AnimalAgeGroup, AnimalSearchParams } from '../../types/api.types';
import {
  activeAnimalFilterLabels,
  animalAgeGroupLabel,
  animalAgeGroups,
  animalGenderLabel,
  animalNoticeEndSoonDays,
  animalRegionLabel,
  applyAnimalSearchFilters,
  changeAnimalConditions,
  defaultAnimalSearch,
  hasAnimalSearchConditions,
  legacyAnimalAgeLabel,
  searchAnimalText,
} from '../../lib/animalSearch';
import { animalRegions } from '../../lib/animalRegions';
import ExpandMoreIcon from '../../assets/icons/material-symbols/expand_more.svg?react';
import ChevronRightIcon from '../../assets/icons/material-symbols/chevron_right.svg?react';
import CloseIcon from '../../assets/icons/material-symbols/close.svg?react';

type Picker = 'region' | 'gender' | 'age';
type Gender = NonNullable<AnimalSearchParams['gender']>;

// 모바일 필터 시트와 PC 선택창이 함께 고치는 조건. 동물 종류와 검색어는 늘 보이는 칸에서 바로 바꾼다.
type ConditionDraft = Pick<
  AnimalSearchParams,
  'region' | 'city' | 'gender' | 'ageGroup' | 'minAge' | 'maxAge' | 'breed' | 'status' | 'noticeEndWithinDays'
>;

interface AnimalSearchFiltersProps {
  filters: AnimalSearchParams;
  onApply: (filters: AnimalSearchParams) => void;
  onReset: () => void;
  shelterContext?: boolean;
}

const speciesOptions: [string, string][] = [['', '전체'], ['DOG', '개'], ['CAT', '고양이'], ['ETC', '기타']];
const genderOptions: [string, string][] = [['', '전체'], ['MALE', '수컷'], ['FEMALE', '암컷'], ['UNKNOWN', '모름']];
const ageHelp = '여러 개 고를 수 있어요. 나이는 출생연도로 계산한 대략값이에요.';
const protectDisabledTitle = '보호소 목록에서 선택한 보호중 조건입니다.';

const searchPlaceholder = {
  desktop: '품종, 털색, 무늬, 발견 장소 또는 공고번호 (예: 푸들, 검은 털 흰 가슴 무늬, 경남-사천-2026-00027)',
  mobile: '품종, 털색, 무늬 또는 공고번호',
};

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-focus';
const secondaryButton = `h-11 flex-1 rounded-xl border border-brand-border bg-white text-sm font-bold text-brand-ink dark:bg-card-dark dark:text-text-dark ${focusRing}`;
const primaryButton = `h-11 flex-1 rounded-xl bg-brand text-sm font-bold text-brand-contrast hover:bg-brand-hover ${focusRing}`;

function draftFrom(filters: AnimalSearchParams): ConditionDraft {
  return {
    region: filters.region,
    city: filters.city,
    gender: filters.gender,
    ageGroup: filters.ageGroup,
    minAge: filters.minAge,
    maxAge: filters.maxAge,
    breed: filters.breed,
    // 공고번호 조회는 보호중 조건을 비워 둔다. 시트에서 조건을 고르면 조회를 끝내고 기본 조건으로 돌아가므로 보호중을 켠 채 시작한다.
    status: filters.noticeNo ? defaultAnimalSearch.status : filters.status,
    noticeEndWithinDays: filters.noticeEndWithinDays,
  };
}

// 시트의 초기화: 처음 화면과 같은 조건(보호중만 켜짐). 적용은 초안에 든 칸만 덮어쓰므로 모든 칸을 빈 값으로 채워 둔다.
const defaultDraft: ConditionDraft = draftFrom(defaultAnimalSearch);

function toggleAgeGroup(current: AnimalAgeGroup[] | undefined, value: AnimalAgeGroup, checked: boolean): AnimalAgeGroup[] {
  const others = (current || []).filter((group) => group !== value);
  return checked ? [...others, value] : others;
}

function useDesktopLayout(): boolean {
  const query = '(min-width: 768px)';
  const [desktop, setDesktop] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop;
}

export default function AnimalSearchFilters({ filters, onApply, onReset, shelterContext = false }: AnimalSearchFiltersProps) {
  const desktop = useDesktopLayout();
  const [searchText, setSearchText] = useState(filters.noticeNo || filters.keyword || '');
  const [openPicker, setOpenPicker] = useState<Picker | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setSearchText(filters.noticeNo || filters.keyword || '');
  }, [filters.noticeNo, filters.keyword]);

  // 화면 폭이 바뀌면 다른 폭의 선택창과 시트는 닫는다.
  useEffect(() => {
    if (desktop) {
      setSheetOpen(false);
    } else {
      setOpenPicker(null);
    }
  }, [desktop]);

  const applyConditions = (patch: Partial<AnimalSearchParams>) => onApply(changeAnimalConditions(filters, patch));

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onApply(searchAnimalText(filters, searchText));
  };

  const closeSheet = () => {
    setSheetOpen(false);
    filterButtonRef.current?.focus();
  };

  const filterLabels = activeAnimalFilterLabels(filters);
  const showReset = hasAnimalSearchConditions(filters);
  const legacyAge = legacyAnimalAgeLabel(filters);
  const legacyChips: { label: string; patch: Partial<AnimalSearchParams> }[] = [];
  if (filters.breed) legacyChips.push({ label: `품종 ${filters.breed}`, patch: { breed: undefined } });
  if (legacyAge) legacyChips.push({ label: legacyAge, patch: { minAge: undefined, maxAge: undefined } });

  return (
    <section aria-label="동물 검색 조건" className="space-y-3 md:space-y-6">
      <form role="search" onSubmit={submitSearch} className="flex gap-2">
        <label className="sr-only" htmlFor="animal-main-search">동물 특징 또는 공고번호 검색</label>
        <input
          id="animal-main-search"
          type="search"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder={desktop ? searchPlaceholder.desktop : searchPlaceholder.mobile}
          className="h-12 min-w-0 flex-1 rounded-xl border border-brand-border bg-white px-4 text-sm text-brand-ink placeholder:text-brand-muted focus:border-brand-focus focus:outline-none focus:ring-2 focus:ring-brand-focus dark:bg-card-dark dark:text-text-dark dark:placeholder:text-gray-400 md:h-14 md:text-base"
        />
        <button type="submit" className={`h-12 w-[72px] shrink-0 rounded-xl bg-brand text-sm font-bold text-brand-contrast hover:bg-brand-hover md:h-14 md:w-[120px] md:text-base ${focusRing}`}>
          검색
        </button>
      </form>

      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        <SegmentedRadio
          legend="동물 종류"
          options={speciesOptions}
          value={filters.species || ''}
          onChange={(species) => applyConditions({ species: species || undefined })}
          className="w-full md:w-auto"
        />

        <div className="hidden flex-wrap items-center gap-3 md:flex">
          <ConditionDropdown
            title="지역"
            label={animalRegionLabel(filters)}
            active={Boolean(filters.region)}
            open={openPicker === 'region'}
            onOpenChange={(open) => setOpenPicker(open ? 'region' : null)}
            panelClassName="w-[520px]"
          >
            {(close) => (
              <RegionPanel
                filters={filters}
                onApply={(region, city) => {
                  applyConditions({ region, city });
                  close();
                }}
              />
            )}
          </ConditionDropdown>

          <ConditionDropdown
            title="성별"
            label={animalGenderLabel(filters.gender)}
            active={Boolean(filters.gender)}
            open={openPicker === 'gender'}
            onOpenChange={(open) => setOpenPicker(open ? 'gender' : null)}
            panelClassName="w-[360px]"
          >
            {(close) => (
              <GenderPanel
                value={filters.gender}
                onApply={(gender) => {
                  applyConditions({ gender });
                  close();
                }}
              />
            )}
          </ConditionDropdown>

          <ConditionDropdown
            title="나이"
            label={animalAgeGroupLabel(filters.ageGroup)}
            active={Boolean(filters.ageGroup?.length)}
            open={openPicker === 'age'}
            onOpenChange={(open) => setOpenPicker(open ? 'age' : null)}
            panelClassName="w-[340px]"
          >
            {(close) => (
              <AgePanel
                value={filters.ageGroup}
                onApply={(ageGroup) => {
                  applyConditions({ ageGroup });
                  close();
                }}
              />
            )}
          </ConditionDropdown>

          <ConditionCheckbox
            label="보호중인 동물만"
            checked={filters.status === 'PROTECT'}
            disabled={shelterContext}
            title={shelterContext ? protectDisabledTitle : undefined}
            onChange={(checked) => applyConditions({ status: checked ? 'PROTECT' : undefined })}
          />
          <ConditionCheckbox
            label="공고 7일 안에 끝남"
            checked={Boolean(filters.noticeEndWithinDays)}
            onChange={(checked) => applyConditions({ noticeEndWithinDays: checked ? animalNoticeEndSoonDays : undefined })}
          />
        </div>

        <div className="flex min-w-0 items-center gap-2 md:hidden">
          <button
            ref={filterButtonRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen(true)}
            className={`inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-bold ${filterLabels.length
              ? 'border-brand-focus bg-brand-selected text-brand-selected-ink'
              : 'border-brand-border bg-white text-brand-ink dark:bg-card-dark dark:text-text-dark'} ${focusRing}`}
          >
            {filterLabels.length ? `필터 ${filterLabels.length}개 적용` : '필터'}
          </button>
          <p className="min-w-0 flex-1 truncate text-xs text-brand-muted dark:text-gray-300">{filterLabels.join(', ')}</p>
          {showReset && <ResetLink onClick={onReset} />}
        </div>

        {legacyChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {legacyChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                aria-label={`${chip.label} 조건 지우기`}
                onClick={() => applyConditions(chip.patch)}
                className={`inline-flex h-9 items-center gap-1 rounded-full border border-brand-focus bg-brand-selected pl-4 pr-3 text-sm font-medium text-brand-selected-ink ${focusRing}`}
              >
                {chip.label}
                <CloseIcon aria-hidden="true" className="icon text-[16px]" />
              </button>
            ))}
          </div>
        )}

        {showReset && (
          <div className="hidden md:ml-auto md:block">
            <ResetLink onClick={onReset} />
          </div>
        )}
      </div>

      {sheetOpen && (
        <FilterSheet
          filters={filters}
          shelterContext={shelterContext}
          onClose={closeSheet}
          onApply={(draft) => {
            applyConditions(draft);
            closeSheet();
          }}
        />
      )}
    </section>
  );
}

function ResetLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`shrink-0 text-sm font-medium text-brand-accent underline underline-offset-4 ${focusRing}`}>
      초기화
    </button>
  );
}

function SegmentedRadio({ legend, options, value, onChange, className = '' }: {
  legend: string;
  options: [string, string][];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={`rounded-full border border-brand-border bg-white p-1 dark:bg-card-dark ${className}`}>
      <legend className="sr-only">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-0.5">
        {options.map(([optionValue, label]) => (
          <label key={optionValue} className="relative block">
            <input
              type="radio"
              name={name}
              value={optionValue}
              checked={value === optionValue}
              onChange={() => onChange(optionValue)}
              className="peer absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
            />
            <span className="pointer-events-none flex h-9 items-center justify-center whitespace-nowrap rounded-full border border-transparent px-4 text-sm font-medium text-brand-muted peer-checked:border-brand-focus peer-checked:bg-brand-selected peer-checked:font-bold peer-checked:text-brand-selected-ink peer-hover:text-brand-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-focus dark:text-gray-300 dark:peer-hover:text-text-dark">
              {label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ConditionCheckbox({ label, checked, onChange, disabled = false, title }: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <label title={title} className={`inline-flex min-h-11 items-center gap-2.5 text-base text-brand-ink dark:text-text-dark ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 rounded-md border-brand-border text-brand focus:ring-2 focus:ring-brand-focus focus:ring-offset-0 disabled:cursor-not-allowed dark:border-gray-600 dark:bg-card-dark dark:checked:bg-brand"
      />
      {label}
    </label>
  );
}

// PC 조건 버튼과 그 아래 작은 선택창. Esc나 바깥 클릭으로 닫히고 포커스는 버튼으로 돌아온다.
function ConditionDropdown({ title, label, active, open, onOpenChange, panelClassName, children }: {
  title: string;
  label: string;
  active: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  panelClassName: string;
  children: (close: () => void) => ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // 부모가 그릴 때마다 새 함수를 넘겨도 문서 이벤트를 다시 걸지 않도록 최신 함수를 담아 둔다.
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });

  const close = () => {
    onOpenChange(false);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    // 선택창을 열면 첫 입력으로 포커스를 옮긴다.
    panelRef.current?.querySelector<HTMLElement>('input, button')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onOpenChangeRef.current(false);
      buttonRef.current?.focus();
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (wrapperRef.current?.contains(event.target as Node)) return;
      onOpenChangeRef.current(false);
      // 바깥의 다른 입력으로 포커스가 옮겨 가지 않았으면 이 버튼으로 돌린다.
      window.requestAnimationFrame(() => {
        const focused = document.activeElement;
        if (!focused || focused === document.body) buttonRef.current?.focus();
      });
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className={`inline-flex h-[38px] items-center gap-1 whitespace-nowrap rounded-full border pl-4 pr-3 text-sm ${active
          ? 'border-brand-focus bg-brand-selected font-bold text-brand-selected-ink'
          : 'border-brand-border bg-white font-medium text-brand-ink dark:bg-card-dark dark:text-text-dark'} ${open ? 'ring-1 ring-brand-focus' : ''} ${focusRing}`}
      >
        {label}
        <ExpandMoreIcon aria-hidden="true" className="icon text-[18px]" />
      </button>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          className={`absolute left-0 top-full z-40 mt-2 rounded-2xl border border-brand-border bg-white p-5 shadow-xl dark:bg-card-dark ${panelClassName}`}
        >
          <h3 id={titleId} className="text-base font-bold text-brand-ink dark:text-text-dark">{title}</h3>
          {children(close)}
        </div>
      )}
    </div>
  );
}

function PanelButtons({ onReset, onApply }: { onReset: () => void; onApply: () => void }) {
  return (
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={onReset} className={secondaryButton}>초기화</button>
      <button type="button" onClick={onApply} className={primaryButton}>적용</button>
    </div>
  );
}

function AgeChoices({ value, onChange, className }: {
  value: AnimalAgeGroup[] | undefined;
  onChange: (value: AnimalAgeGroup[]) => void;
  className: string;
}) {
  return (
    <div className={className}>
      {animalAgeGroups.map((group) => (
        <ConditionCheckbox
          key={group.value}
          label={group.label}
          checked={Boolean(value?.includes(group.value))}
          onChange={(checked) => onChange(toggleAgeGroup(value, group.value, checked))}
        />
      ))}
    </div>
  );
}

function AgePanel({ value, onApply }: { value: AnimalAgeGroup[] | undefined; onApply: (value: AnimalAgeGroup[]) => void }) {
  const [draft, setDraft] = useState<AnimalAgeGroup[]>(value || []);
  return (
    <>
      <AgeChoices value={draft} onChange={setDraft} className="mt-2 flex flex-col" />
      <p className="mt-2 text-xs leading-5 text-brand-muted dark:text-gray-300">{ageHelp}</p>
      <PanelButtons onReset={() => setDraft([])} onApply={() => onApply(draft)} />
    </>
  );
}

function GenderPanel({ value, onApply }: { value: Gender | undefined; onApply: (value: Gender | undefined) => void }) {
  const [draft, setDraft] = useState<string>(value || '');
  return (
    <>
      <SegmentedRadio legend="성별" options={genderOptions} value={draft} onChange={setDraft} className="mt-3" />
      <PanelButtons onReset={() => setDraft('')} onApply={() => onApply((draft || undefined) as Gender | undefined)} />
    </>
  );
}

function RegionPanel({ filters, onApply }: {
  filters: AnimalSearchParams;
  onApply: (region: string | undefined, city: string | undefined) => void;
}) {
  const [region, setRegion] = useState(filters.region || '');
  const [city, setCity] = useState(filters.city || '');
  const [query, setQuery] = useState('');
  return (
    <>
      <p className="mt-1 text-xs text-brand-muted dark:text-gray-300">시·도와 시·군·구를 차례로 선택하세요.</p>
      <input
        aria-label="지역명 검색"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="지역명 검색"
        className="mt-3 h-11 w-full rounded-xl border border-brand-border bg-white px-4 text-sm text-brand-ink placeholder:text-brand-muted focus:border-brand-focus focus:outline-none focus:ring-2 focus:ring-brand-focus dark:bg-card-dark dark:text-text-dark"
      />
      <RegionPicker
        region={region}
        city={city}
        query={query}
        layout="columns"
        onRegion={(next) => {
          setRegion(next);
          setCity('');
        }}
        onCity={setCity}
      />
      <PanelButtons
        onReset={() => {
          setRegion('');
          setCity('');
        }}
        onApply={() => onApply(region || undefined, city || undefined)}
      />
    </>
  );
}

// 시·도와 시·군·구 두 단계 고르기. PC는 두 칸을 나란히, 모바일 시트는 한 칸씩 차례로 보인다.
function RegionPicker({ region, city, query = '', layout, onRegion, onCity }: {
  region: string;
  city: string;
  query?: string;
  layout: 'columns' | 'steps';
  onRegion: (region: string) => void;
  onCity: (city: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const activeRegion = animalRegions.find((option) => option.value === region);
  const keyword = query.trim();
  const regions = animalRegions.filter((option) => !keyword || `${option.label} ${option.cities.join(' ')}`.includes(keyword));
  const showRegions = layout === 'columns' || !region;
  const showCities = layout === 'columns' || Boolean(region);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => listRef.current?.scrollTo({ top: 0 }));
    return () => window.cancelAnimationFrame(frame);
  }, [region]);

  return (
    <div
      ref={listRef}
      className={`mt-3 overflow-y-auto overscroll-contain [overflow-anchor:none] ${layout === 'columns' ? 'grid max-h-[320px] grid-cols-2 gap-5' : 'max-h-[280px]'}`}
    >
      {showRegions && (
        <div className={layout === 'columns' ? 'border-r border-brand-border pr-5' : ''}>
          <p className="mb-1 text-xs font-bold text-brand-ink dark:text-text-dark">시·도</p>
          {regions.map((option) => (
            <PickerOption key={option.value} selected={region === option.value} onClick={() => onRegion(option.value)}>
              {option.label}
            </PickerOption>
          ))}
        </div>
      )}
      {showCities && (
        <div>
          <p className="mb-1 text-xs font-bold text-brand-ink dark:text-text-dark">시·군·구</p>
          {layout === 'steps' && (
            <button type="button" onClick={() => onRegion('')} className={`mb-1 min-h-11 w-full border-b border-brand-border px-3 text-left text-sm font-bold text-brand-accent ${focusRing}`}>
              ‹ 시·도 다시 선택
            </button>
          )}
          {activeRegion ? activeRegion.cities.map((option) => (
            <PickerOption
              key={option}
              selected={(option === '전체' && !city) || city === option}
              onClick={() => onCity(option === '전체' ? '' : option)}
            >
              {option === '전체' ? `${activeRegion.label} 전체` : option}
            </PickerOption>
          )) : <p className="py-4 text-sm text-brand-muted dark:text-gray-300">시·도를 먼저 선택하세요.</p>}
        </div>
      )}
    </div>
  );
}

function PickerOption({ children, selected, onClick }: { children: ReactNode; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-11 w-full items-center justify-between border-b border-brand-border px-3 text-left text-sm ${selected
        ? 'font-bold text-brand-accent'
        : 'text-brand-ink hover:bg-stone-50 dark:text-text-dark dark:hover:bg-stone-800'} ${focusRing}`}
    >
      <span>{children}</span>
      {selected && <span aria-hidden="true">✓</span>}
    </button>
  );
}

// 모바일 필터 시트. 안에서 바꾼 값은 초안이고 "결과 N마리 보기"를 눌러야 적용된다.
function FilterSheet({ filters, shelterContext, onClose, onApply }: {
  filters: AnimalSearchParams;
  shelterContext: boolean;
  onClose: () => void;
  onApply: (draft: ConditionDraft) => void;
}) {
  const [draft, setDraft] = useState<ConditionDraft>(() => draftFrom(filters));
  const [regionOpen, setRegionOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const update = (patch: Partial<ConditionDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const preview = applyAnimalSearchFilters(filters, changeAnimalConditions(filters, draft));
  const count = useQuery({
    queryKey: ['animal-search-count', preview],
    queryFn: ({ signal }) => getAnimals({ ...preview, page: 0, size: 1 }, signal),
    retry: false,
    staleTime: 30_000,
  });
  const applyLabel = count.data ? `결과 ${count.data.totalElements.toLocaleString()}마리 보기` : '결과 보기';

  useEffect(() => {
    closeButtonRef.current?.focus();
    // 시트가 열려 있는 동안 뒤 화면은 스크롤되지 않게 한다.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      // 포커스가 시트 밖으로 나가지 않게 처음과 끝에서 돌린다.
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button, input, [href], [tabindex]:not([tabindex="-1"])')]
        .filter((element) => !element.hasAttribute('disabled'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const resetDraft = () => {
    setDraft(shelterContext ? { ...defaultDraft, status: filters.status } : defaultDraft);
    setRegionOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      <button type="button" tabIndex={-1} aria-label="필터 닫기" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-black/40" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="absolute inset-x-0 bottom-0 top-[min(96px,10dvh)] flex flex-col rounded-t-2xl bg-white shadow-2xl dark:bg-card-dark"
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-brand-border" />
        <div className="flex shrink-0 items-center justify-between pl-5 pr-2">
          <h2 id={titleId} className="text-lg font-bold text-brand-ink dark:text-text-dark">필터</h2>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="닫기" className={`flex size-11 items-center justify-center rounded-lg text-brand-ink dark:text-text-dark ${focusRing}`}>
            <CloseIcon aria-hidden="true" className="icon text-[22px]" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pb-6 pt-2">
          <div>
            <p className="text-base font-bold text-brand-ink dark:text-text-dark">지역</p>
            <button
              type="button"
              aria-expanded={regionOpen}
              onClick={() => setRegionOpen((open) => !open)}
              className={`mt-2.5 flex h-12 w-full items-center justify-between rounded-xl border px-4 text-left text-base ${draft.region
                ? 'border-brand-focus bg-brand-selected font-bold text-brand-selected-ink'
                : 'border-brand-border bg-white text-brand-ink dark:bg-card-dark dark:text-text-dark'} ${focusRing}`}
            >
              <span className="truncate">{draft.region ? animalRegionLabel(draft) : '전체 지역'}</span>
              <ChevronRightIcon aria-hidden="true" className={`icon text-[20px] transition-transform ${regionOpen ? 'rotate-90' : ''}`} />
            </button>
            {regionOpen && (
              <RegionPicker
                region={draft.region || ''}
                city={draft.city || ''}
                layout="steps"
                onRegion={(region) => update({ region: region || undefined, city: undefined })}
                onCity={(city) => {
                  update({ city: city || undefined });
                  setRegionOpen(false);
                }}
              />
            )}
          </div>

          <div>
            <p className="text-base font-bold text-brand-ink dark:text-text-dark">성별</p>
            <SegmentedRadio
              legend="성별"
              options={genderOptions}
              value={draft.gender || ''}
              onChange={(gender) => update({ gender: (gender || undefined) as Gender | undefined })}
              className="mt-2.5 w-full"
            />
          </div>

          <div>
            <p className="text-base font-bold text-brand-ink dark:text-text-dark">나이</p>
            <AgeChoices
              value={draft.ageGroup}
              onChange={(ageGroup) => update({ ageGroup })}
              className="mt-1 flex flex-wrap gap-x-5"
            />
            <p className="mt-1 text-xs leading-5 text-brand-muted dark:text-gray-300">{ageHelp}</p>
          </div>

          <div className="flex flex-col">
            <ConditionCheckbox
              label="보호중인 동물만"
              checked={draft.status === 'PROTECT'}
              disabled={shelterContext}
              title={shelterContext ? protectDisabledTitle : undefined}
              onChange={(checked) => update({ status: checked ? 'PROTECT' : undefined })}
            />
            <ConditionCheckbox
              label="공고 7일 안에 끝남"
              checked={Boolean(draft.noticeEndWithinDays)}
              onChange={(checked) => update({ noticeEndWithinDays: checked ? animalNoticeEndSoonDays : undefined })}
            />
          </div>
        </div>

        <div className="flex shrink-0 gap-3 border-t border-brand-border px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
          <button type="button" onClick={resetDraft} className={`${secondaryButton} h-12 max-w-[40%]`}>초기화</button>
          <button type="button" onClick={() => onApply(draft)} className={`${primaryButton} h-12`}>{applyLabel}</button>
        </div>
      </div>
    </div>
  );
}
