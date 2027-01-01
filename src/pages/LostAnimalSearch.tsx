import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { readLostSearchSession, saveLostSearchSession, clearLostSearchSession } from '../lib/lostSearchSession';
import { findLostCandidates } from '../api/lostSearch.api';
import type { LostCandidate } from '../api/lostSearch.api';
import placeholder from '../assets/image-placeholder.svg';
import uploadIcon from '../assets/lost-search-upload.svg';
import DateField from '../components/common/DateField';
import { dateProblem } from '../lib/dateField';
import { koreaToday } from '../lib/shelterDiscovery';
import Button from '../components/common/Button';
import { buttonClass } from '../lib/button';
import { checkboxClass, radioClass } from '../lib/checkbox';
import { usageSession } from '../lib/usageCollector';

const statusLabels: Record<string, string> = {
  NOTICE: '공고 중', PROTECT: '보호 중', ADOPTION_PENDING: '입양 대기', ADOPTED: '입양 완료',
  RETURNED: '종료(반환)', EUTHANIZED: '종료(안락사)', NATURAL_DEATH: '종료(자연사)',
  DONATED: '종료(기증)', RELEASED: '종료(방사)', ESCAPED: '종료(탈출)', UNKNOWN: '상태 미상',
};
const evidenceLabels: Record<string, string> = {
  FOUND_ON_OR_AFTER_LOST_DATE: '실종일 이후 발견', DISCOVERY_PLACE_TEXT_MATCH: '발견 장소에 지역명 포함',
  REGISTERED_DESCRIPTION_TEXT_MATCH: '등록된 특징에 일치하는 표현',
};
const fieldClass = 'w-full rounded-xl border border-border-light bg-white p-3 text-sm text-text-light focus:outline-none focus:ring-2 focus:ring-brand-focus dark:border-border-dark dark:bg-card-dark dark:text-text-dark';
// 기다리는 동안과 실패했을 때 결과 자리에 놓는 카드
const waitCardClass = 'flex min-h-80 flex-col items-center justify-center rounded-2xl border border-border-light px-6 py-8 text-center lg:min-h-[360px] dark:border-border-dark';

// 움직임 줄이기를 켠 기기에서는 미끄러지지 않고 바로 옮긴다.
function moveTo(target: HTMLElement | null, block: ScrollLogicalPosition) {
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

export default function LostAnimalSearch() {
  const routeLocation = useLocation();
  const [restored] = useState(() => readLostSearchSession(routeLocation.key));
  const [photo, setPhoto] = useState<File | null>(restored?.photo ?? null);
  const [preview, setPreview] = useState('');
  const [species, setSpecies] = useState<'DOG' | 'CAT'>(restored?.species ?? 'DOG');
  const [lostDate, setLostDate] = useState(restored?.lostDate ?? '');
  const [dateUnreadable, setDateUnreadable] = useState(false);
  const wrongDate = dateProblem('실종 날짜를', lostDate, dateUnreadable, koreaToday());
  const [region, setRegion] = useState(restored?.region ?? '');
  const [description, setDescription] = useState(restored?.description ?? '');
  const [includeAdoptedOrReturned, setIncludeAdoptedOrReturned] = useState(restored?.includeAdoptedOrReturned ?? false);
  const [includeDeceased, setIncludeDeceased] = useState(restored?.includeDeceased ?? false);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'success' | 'error'>(restored?.phase ?? 'idle');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<LostCandidate[]>(restored?.results ?? []);
  const [deceasedResults, setDeceasedResults] = useState<LostCandidate[]>(restored?.deceasedResults ?? []);
  const fileInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const photoRevision = useRef(0);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const scrollRestored = useRef(false);
  const waited = useRef(false);

  useEffect(() => () => {
    request.current?.abort();
    photoRevision.current++;
  }, [routeLocation.key]);
  useEffect(() => {
    if (!restored || scrollRestored.current || (restored.photo && !preview)) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, restored.scrollY);
      scrollRestored.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [restored, preview]);
  useEffect(() => {
    if (!photo) { setPreview(''); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (phase === 'loading') {
      // 찾기 버튼은 결과와 멀리 떨어져 있어, 누를 때 결과 자리로 옮긴다. 결과가 올 때는 화면을 움직이지 않는다.
      moveTo(resultHeading.current, 'start');
    } else if (waited.current && phase !== 'idle' && document.activeElement === document.body) {
      // 초점을 둔 검색 취소 버튼이 검색이 끝나며 사라졌으면 결과 제목으로 되돌린다.
      // 다른 칸으로 옮겼으면 그대로 둔다. 초점을 빼앗으면 이어서 쓰는 글자가 사라진다.
      resultHeading.current?.focus({ preventScroll: true });
    }
    waited.current = phase === 'loading';
  }, [phase]);

  function rememberSearch() {
    saveLostSearchSession(routeLocation.key, { photo, species, lostDate, region, description, includeAdoptedOrReturned,
      includeDeceased, results, deceasedResults, phase: 'success', scrollY: window.scrollY });
  }

  function invalidate() {
    scrollRestored.current = true;
    clearLostSearchSession();
    revision.current++;
    request.current?.abort();
    request.current = null;
    setPhase('idle'); setResults([]); setDeceasedResults([]); setError('');
  }

  async function selectPhoto(file?: File) {
    if (!file) return;
    invalidate();
    const version = ++photoRevision.current;
    setPhoto(null); setValidating(true);
    try {
      if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('사진은 5MiB 이하로 선택해 주세요.');
      if (!['image/jpeg', 'image/png'].includes(file.type)) throw new Error('JPG 또는 PNG 사진을 선택해 주세요.');
      const image = await createImageBitmap(file);
      const tooLarge = image.width * image.height > 16_000_000;
      image.close();
      if (tooLarge) throw new Error('사진 해상도는 1600만 픽셀 이하로 선택해 주세요.');
      if (version === photoRevision.current) setPhoto(file);
    } catch (cause) {
      if (version === photoRevision.current) setError(cause instanceof Error && cause.name !== 'InvalidStateError'
        ? cause.message : '사진을 읽을 수 없어요. 다른 JPG·PNG 사진을 선택해 주세요.');
    } finally {
      if (version === photoRevision.current) setValidating(false);
    }
  }

  function removePhoto() {
    photoRevision.current++; invalidate(); setPhoto(null); setValidating(false);
    if (fileInput.current) fileInput.current.value = '';
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!photo || validating || phase === 'loading') return;
    if (wrongDate) { setError(wrongDate); return; }
    invalidate();
    const version = revision.current;
    const controller = new AbortController(); request.current = controller;
    setPhase('loading');
    try {
      const found = await findLostCandidates({ image: photo, species, lostDate, region, description, includeAdoptedOrReturned, includeDeceased }, controller.signal);
      if (version !== revision.current || controller.signal.aborted) return;
      setResults(found.candidates); setDeceasedResults(found.deceasedCandidates); setPhase('success');
      // 사진과 적은 설명은 남기지 않는다.
      usageSession.search(undefined, { species, region, category: 'photo', resultCount: found.candidates.length }, true);
    } catch (cause) {
      if (version !== revision.current || controller.signal.aborted) return;
      setError(cause instanceof Error ? cause.message : '검색을 완료하지 못했어요. 다시 시도해 주세요.');
      setPhase('error');
    } finally {
      if (version === revision.current) request.current = null;
    }
  }

  function cancelSearch(block: ScrollLogicalPosition) {
    invalidate();
    requestAnimationFrame(() => moveTo(searchButton.current, block));
  }

  function searchOption(title: string, help: string, checked: boolean, setChecked: (value: boolean) => void) {
    return <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${checked ? 'border-brand-ink dark:border-text-dark' : 'border-border-light dark:border-border-dark'}`}>
      <input type="checkbox" aria-label={title} checked={checked} onChange={e => { invalidate(); setChecked(e.target.checked); }} className={`${checkboxClass} mt-0.5 text-brand-ink dark:text-brand`} />
      <span><span className="block text-sm font-bold">{title}</span><span className="mt-1 block text-xs leading-5 text-gray-500 dark:text-gray-400">{help}</span></span>
    </label>;
  }

  // 사망 기록 카드는 흐린 면으로 살아 있는 후보와 구분한다.
  function candidateCard({ animal, shelterPhone, matchedEvidence }: LostCandidate, deceased: boolean) {
    // 사망 기록 구역의 제목(h3) 아래에 놓이므로 카드 제목은 한 단계 낮춘다.
    const Title = deceased ? 'h4' : 'h3';
    return <article key={animal.id} className={`min-w-0 overflow-hidden rounded-2xl border border-border-light dark:border-border-dark ${deceased ? 'bg-gray-50 dark:bg-black/20' : 'bg-card-light dark:bg-card-dark'}`}>
      <img src={animal.imageUrl || placeholder} onError={e => { if (e.currentTarget.src !== new URL(placeholder, location.href).href) e.currentTarget.src = placeholder; }} alt={`${animal.breed || '동물'} 후보 사진`} className="aspect-[4/3] w-full bg-gray-50 object-contain dark:bg-black/20" loading="lazy" />
      <div className="space-y-3 p-4"><p className={`text-xs font-bold ${deceased ? 'text-gray-600 dark:text-gray-300' : 'text-emerald-700 dark:text-brand-accent'}`}>{statusLabels[animal.status] || '상태 확인 필요'}</p>
        <Title className="break-words text-lg font-bold">{animal.breed || (animal.species === 'CAT' ? '고양이' : '강아지')} · {animal.gender === 'MALE' ? '수컷' : animal.gender === 'FEMALE' ? '암컷' : '성별 미상'}</Title>
        <dl className="space-y-2 break-words text-sm leading-5 text-gray-600 dark:text-gray-300"><div><dt className="inline">발견일 </dt><dd className="inline">{animal.happenDate || '미상'}</dd></div><div><dt>발견 장소</dt><dd>{animal.happenPlace || '미상'}</dd></div><div><dt className="sr-only">보호소</dt><dd>{animal.shelterName || '보호소 정보 확인 필요'}</dd></div></dl>
        {matchedEvidence.filter(e => evidenceLabels[e]).length > 0 && <ul className="flex flex-wrap gap-1.5">{[...new Set(matchedEvidence)].filter(e => evidenceLabels[e]).map(e => <li key={e} className="rounded-lg bg-brand-soft px-2 py-1 text-xs leading-5">{evidenceLabels[e]}</li>)}</ul>}
        <Link to={`/animals/${animal.id}`} onClick={rememberSearch} state={{ from: 'lost-search', lostSearchEntryKey: routeLocation.key }} className={buttonClass({ variant: 'secondary', className: 'w-full' })}>공고 상세 보기</Link>
        {shelterPhone && /^\+?[0-9 ()-]{5,30}$/.test(shelterPhone) && <a href={`tel:${shelterPhone.replace(/[^+0-9]/g, '')}`} className="block py-2 text-center text-sm font-medium text-brand-accent underline-offset-4 hover:underline">보호소 문의: {shelterPhone}</a>}
      </div>
    </article>;
  }

  return <main className="container mx-auto px-4 pb-16 pt-8 md:pt-12">
    <nav aria-label="현재 위치" className="mb-6 text-xs text-gray-500 dark:text-gray-400"><Link to="/" className="hover:underline">홈</Link> / 실종동물 찾기</nav>
    <p className="mb-3 text-xs font-bold text-brand-accent">실종동물 찾기</p>
    <h1 className="text-2xl font-bold leading-snug md:text-3xl">다시 만날 단서,<br className="sm:hidden" /> 사진으로 찾아보세요</h1>
    <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">올려주신 사진과 닮은 동물을 수집된 구조동물 공고에서 찾아드려요.</p>
    <p className="mb-6 mt-2 text-sm leading-6 text-gray-600 dark:text-gray-300">사진이 닮아도 다른 동물일 수 있어요. 발견일·장소와 몸의 무늬를 확인한 뒤 보호소에 문의해 주세요.</p>
          <fieldset className="mb-8 max-w-[400px]"><legend className="mb-3 text-sm font-bold">어떤 동물을 찾고 계세요?</legend>
            <div className="grid grid-cols-2 gap-3">{(['DOG', 'CAT'] as const).map(value => <label key={value} className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-bold ${species === value ? 'border-brand-focus bg-brand-selected text-brand-selected-ink' : 'border-border-light dark:border-border-dark'}`}>
              <input type="radio" name="species" value={value} checked={species === value} onChange={() => { invalidate(); setSpecies(value); }} className={radioClass} />
              {value === 'DOG' ? '강아지' : '고양이'}
            </label>)}</div>
          </fieldset>
    <div className="grid items-start gap-8 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] xl:gap-10">
      <section aria-labelledby="input-heading" className="min-w-0">
        <h2 id="input-heading" className="mb-5 text-xl font-bold">찾는 동물 정보</h2>
        <form id="lost-search-form" onSubmit={search} className="space-y-5">

          <div className="rounded-2xl border border-border-light bg-brand-soft p-4 dark:border-accent-border-dark">
            {photo ? <img src={preview || undefined} alt="선택한 실종동물 사진" className="mb-4 h-56 w-full rounded-xl bg-white object-contain dark:bg-black/20" /> : <>
              <img src={uploadIcon} alt="" className="mb-3 h-7 w-7" />
              <p className="font-bold">아이의 사진을 올려주세요</p><p className="mb-4 mt-2 text-xs leading-5 text-gray-600 dark:text-gray-300">얼굴과 몸의 무늬가 잘 보이는<br />사진 한 장을 선택해 주세요.</p>
            </>}
            <input ref={fileInput} type="file" accept="image/jpeg,image/png" aria-label="실종동물 사진" className="sr-only" tabIndex={-1} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void selectPhoto(file); }} />
            <div className="flex gap-2"><Button variant="secondary" onClick={() => fileInput.current?.click()} className="flex-1">{photo ? '사진 변경하기' : '사진 선택하기'}</Button>
              {photo && <Button variant="secondary" onClick={removePhoto}>삭제</Button>}</div>
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">JPG 또는 PNG, 최대 5MiB, 1600만 픽셀</p>
            {validating && <p role="status" className="mt-2 text-sm">사진을 확인하고 있어요…</p>}
          </div>
          <fieldset className="space-y-4"><legend className="mb-3 text-sm font-bold">기억나는 정보를 더해 주세요 (선택)</legend>
            <DateField label="실종 날짜" value={lostDate} max={koreaToday()} onChange={(value, unreadable) => { invalidate(); setLostDate(value); setDateUnreadable(unreadable); }} labelClassName="font-medium" errorId={error && error === wrongDate ? 'lost-search-error' : undefined} />
            <label className="block text-sm font-medium">실종 지역<input value={region} maxLength={100} onChange={e => { invalidate(); setRegion(e.target.value); }} placeholder="예: 상주시 동문동" className={`${fieldClass} mt-2`} /></label>
            <label className="block text-sm font-medium">털색·무늬·특징<textarea aria-label="털색·무늬·특징" value={description} maxLength={500} rows={3} onChange={e => { invalidate(); setDescription(e.target.value); }} placeholder="예: 흰 털, 갈색 귀, 목에 빨간 목줄" className={`${fieldClass} mt-2 resize-y`} /></label>
            <p className="text-xs leading-5 text-gray-500 dark:text-gray-400">모르는 항목은 비워 두셔도 돼요. 부가정보는 후보 순서를 보완하며, 조건이 다르다고 제외하지 않아요.</p>
          </fieldset>
          <fieldset className="space-y-3"><legend className="mb-3 text-sm font-bold">검색 범위</legend>
            {searchOption('보호소를 떠난 동물도 포함', '입양, 반환, 기증, 방사로 보호소를 떠난 동물도 단서로 확인해요.', includeAdoptedOrReturned, setIncludeAdoptedOrReturned)}
            {searchOption('보호 중 사망한 기록도 확인', '보호소에서 자연사하거나 안락사된 동물의 기록을 살아 있는 후보와 섞지 않고 아래에 따로 보여드려요.', includeDeceased, setIncludeDeceased)}
          </fieldset>
          {error && <p id="lost-search-error" role="alert" className="rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
          {phase === 'loading' ? <Button key="cancel" variant="secondary" size="medium" onClick={event => { event.preventDefault(); cancelSearch('nearest'); }} className="w-full">검색 취소</Button> : <Button key="submit" ref={searchButton} type="submit" data-log="photo_search" size="medium" disabled={!photo || validating} className="w-full">{phase === 'error' ? '다시 시도하기' : '사진으로 후보 찾기'}</Button>}
          <p className="text-xs leading-5 text-gray-500 dark:text-gray-400">사진은 검색에만 사용하며 저장하지 않아요.</p>
        </form>
      </section>
      <section aria-labelledby="result-heading" aria-busy={phase === 'loading'} className="min-w-0">
        <h2 ref={resultHeading} tabIndex={-1} id="result-heading" className="scroll-mt-6 mb-5 text-xl font-bold focus:outline-none">{phase === 'success' ? `확인할 후보 ${results.length}마리` : '함께 확인할 후보'}</h2>
        <div aria-live="polite">
          {phase === 'loading' && <div className={waitCardClass}>
            <span className="mb-6 h-12 w-12 animate-spin rounded-full border-4 border-border-light border-t-brand motion-reduce:animate-none dark:border-border-dark dark:border-t-brand" />
            <p className="font-bold">닮은 동물을 찾고 있어요</p>
            <p className="mb-6 mt-2 text-sm text-gray-500 dark:text-gray-400">사진과 공고 정보를 확인하고 있어요. <br className="sm:hidden" />보통 3~5초 걸려요.</p>
            <Button variant="secondary" onClick={() => cancelSearch('center')}>검색 취소</Button>
          </div>}
          {phase === 'idle' && <div className="rounded-2xl border border-dashed border-brand-focus bg-brand-soft p-8 text-center dark:border-accent-border-dark"><p className="font-bold">사진을 선택하고 후보를 찾아보세요</p><p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">기본 검색은 현재 공고·보호 중인 동물을 확인해요.<br />사진이 닮아도 다른 동물일 수 있어요.<br />막 등록된 공고는 검색에 반영되기까지 시간이 걸릴 수 있어요. 최근 공고는 동물 목록에서도 확인해 주세요.</p></div>}
          {phase === 'error' && <div className={waitCardClass}>
            <p className="font-bold">검색이 완료되지 않았어요</p>
            <p className="mb-6 mt-2 break-keep text-sm text-gray-500 dark:text-gray-400">{error}<br />조건과 사진은 그대로 있어요.</p>
            <Button type="submit" form="lost-search-form" variant="secondary">다시 시도하기</Button>
          </div>}
          {phase === 'success' && results.length > 0 && <p className="sr-only">확인할 후보 {results.length}마리를 찾았어요</p>}
          {phase === 'success' && results.length === 0 && <div className="rounded-2xl border border-border-light p-8 dark:border-border-dark"><p className="font-bold">이번 검색에서는 후보를 찾지 못했어요</p><p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">수집되지 않았거나 검색 가능한 사진이 없는 공고도 있어요. 막 등록된 공고는 검색에 반영되기까지 시간이 걸릴 수 있어요.<br />다른 사진으로 다시 확인하거나 보호소에 문의해 주세요. 최근 공고는 동물 목록에서도 확인해 주세요.</p></div>}
        </div>
        {phase === 'success' && results.length > 0 && <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{results.map(candidate => candidateCard(candidate, false))}</div>
        </>}
        {phase === 'success' && (includeDeceased ? <section aria-labelledby="deceased-heading" className="mt-5 rounded-2xl border border-border-light p-4 sm:p-6 dark:border-border-dark">
          <h3 id="deceased-heading" className="text-xl font-bold">보호 중 사망한 기록 {deceasedResults.length}건</h3>
          <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">{deceasedResults.length > 0
            ? '보호소에서 자연사하거나 안락사된 동물의 기록이에요. 사진이 닮아도 다른 동물일 수 있으니 발견일과 장소, 몸의 무늬를 함께 확인해 주세요.'
            : '보호소에서 자연사하거나 안락사된 기록 중에서는 닮은 동물을 찾지 못했어요.'}</p>
          {deceasedResults.length > 0 && <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{deceasedResults.map(candidate => candidateCard(candidate, true))}</div>}
        </section> : <div className="mt-5 rounded-2xl bg-gray-100 p-4 dark:bg-card-dark">
          <p className="font-medium">찾는 동물이 없나요?</p>
          <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-300">보호소에서 사망한 동물의 기록은 &apos;보호 중 사망한 기록도 확인&apos;을 선택하고 다시 찾으면 후보 아래에 따로 보여드려요.</p>
        </div>)}
      </section>
    </div>
  </main>;
}
