import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { publicShelterById } from '../api/publicShelters.api';
import { shelterListReturnTo } from '../lib/shelterDiscovery';
import { getAnimals } from '../api/animals.api';
import { recordAnimalSearch } from '../lib/usageCollector';
import { hasConditions } from '../lib/usageRecords';
import type { AnimalSearchParams } from '../types/api.types';
import {
  applyAnimalSearchFilters,
  defaultAnimalSearch,
  hasAnimalRelevanceSearch,
  maxAnimalSearchResults,
  readAnimalSearch,
  relevanceAnimalSearchSort,
  visibleAnimalSearchPages,
  writeAnimalSearch,
} from '../lib/animalSearch';
import AnimalSearchCard from '../components/animals/AnimalSearchCard';
import AnimalSearchFilters from '../components/animals/AnimalSearchFilters';
import AnimalSearchPagination from '../components/animals/AnimalSearchPagination';

// 결과 수 아래에 지금 순서를 알리는 문구
const sortCaptions: Record<string, string> = {
  [relevanceAnimalSearchSort]: '입력한 특징과 가까운 순서로 보여드려요.',
  'createdAt,desc': '최근 접수된 동물부터 보여드려요.',
  'happenDate,desc': '최근 접수된 동물부터 보여드려요.',
  'happenDate,asc': '발견된 지 오래된 동물부터 보여드려요.',
  'noticeEndDate,asc': '공고가 먼저 끝나는 동물부터 보여드려요.',
  'age,asc': '나이가 어린 동물부터 보여드려요.',
};

export default function Animals() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => readAnimalSearch(searchParams), [searchParams]);
  const shelterContext = Boolean(filters.shelterId && filters.intakeFrom && filters.intakeTo);
  const shelterReturnTo = shelterListReturnTo(searchParams.get('shelterReturnTo'));
  const shelter = useQuery({ queryKey: ['public-shelter-id', filters.shelterId],
    queryFn: ({ signal }) => publicShelterById(filters.shelterId!, signal), enabled: shelterContext, retry: false });
  const setFilters = (next: AnimalSearchParams) => {
    const params = writeAnimalSearch(shelterContext ? { ...next, shelterId: filters.shelterId,
      intakeFrom: filters.intakeFrom, intakeTo: filters.intakeTo, status: 'PROTECT' } : next);
    if (shelterContext) params.set('shelterReturnTo', shelterReturnTo);
    setSearchParams(params);
  };
  const resetFilters = () => setFilters({ ...defaultAnimalSearch, ...(shelterContext ? { sort: 'happenDate,desc' } : {}) });
  const searchReturnTo = `/animals${searchParams.size ? `?${searchParams.toString()}` : ''}`;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['animals', filters],
    queryFn: () => getAnimals(filters),
  });

  useEffect(() => {
    if (data && hasConditions(searchParams)) recordAnimalSearch(filters, data.totalElements);
  }, [data, filters, searchParams]);

  const handleFilterChange = (next: AnimalSearchParams) => setFilters(applyAnimalSearchFilters(filters, next));
  const handlePageChange = (page: number) => {
    setFilters({ ...filters, page });
    window.scrollTo({ top: 500, behavior: 'smooth' });
  };

  const animals = data?.content || [];
  const totalElements = data?.totalElements || 0;
  const totalPages = visibleAnimalSearchPages(data?.totalPages || 0, filters.size || defaultAnimalSearch.size);
  const currentPage = data?.number || 0;
  const relevanceSearch = hasAnimalRelevanceSearch(filters);
  const sort = filters.sort || defaultAnimalSearch.sort;
  // 공고 7일 조건이 없으면 오래 기다린 순과 거의 같은 목록이라 숨긴다. 이미 공유된 주소로 들어온 때는 보인다.
  const noticeEndSort = Boolean(filters.noticeEndWithinDays) || sort === 'noticeEndDate,asc';
  const sortCaption = shelterContext && sort === 'createdAt,desc' ? '최근 등록된 동물부터 보여드려요.' : sortCaptions[sort];
  // 결과를 아직 못 받았거나 못 받아 온 때는 숫자를 보이지 않는다. 0마리로 보이면 결과가 없는 것으로 읽힌다.
  const resultTitle = data ? `검색 결과 ${totalElements.toLocaleString()}마리` : isLoading ? '검색 결과 불러오는 중' : '검색 결과';

  return (
    <>
      {shelterContext && <section aria-label="선택한 보호소와 접수일" className="bg-brand-soft text-brand-ink dark:border dark:border-accent-border-dark dark:text-gray-200">
        <div className="mx-auto max-w-[1504px] space-y-3 px-4 py-6 md:px-6">
          <Link to={shelterReturnTo} className="inline-flex min-h-11 items-center rounded-lg border border-brand-border bg-white px-4 text-sm font-medium dark:bg-gray-800">← 보호소 목록으로</Link>
          <h2 className="text-xl font-bold">{shelter.data?.name || (shelter.isError ? '선택한 보호소' : '보호소 이름 확인 중…')}</h2>
          {shelter.isError && <p role="alert" className="text-sm">보호소 정보를 불러오지 못했어요. <button type="button" onClick={() => void shelter.refetch()} className="min-h-11 underline-offset-4 font-semibold hover:underline">다시 시도</button></p>}
          <div className="flex flex-wrap gap-2 text-xs font-medium">{['이 보호소만', '보호중'].map(label => <span key={label} className="rounded-full bg-brand-selected text-brand-selected-ink px-4 py-2 ">✓ {label}</span>)}</div>
          <p className="text-sm">접수일 {filters.intakeFrom} – {filters.intakeTo}</p>
          <p className="text-xs leading-5 text-brand-muted">기간·보호소 변경은 목록에서 할 수 있어요. 수집 정보와 실제 보호 상태는 다를 수 있어요.</p>
        </div>
      </section>}
      <main className="mx-auto w-full max-w-[1504px] px-4 pb-14 pt-10 md:px-6 md:pb-20 md:pt-14">
        <header className="mb-8 md:mb-10">
          <p className="text-sm font-bold text-brand-accent">동물 검색</p>
          <h1 className="mt-2 break-keep text-[28px] font-bold leading-tight tracking-[-0.025em] text-brand-ink dark:text-text-dark md:text-[38px]">{shelterContext ? '이 보호소의 동물을 만나보세요' : '기억나는 특징으로 빠르게 찾아보세요'}</h1>
          <p className="mt-3 max-w-5xl text-sm leading-6 text-brand-muted dark:text-gray-300 md:text-base">{shelterContext ? '선택한 보호소와 접수일 범위 안에서 동물의 특징으로 더 좁혀보세요.' : (
            <>
              <span className="hidden md:inline">품종, 털색, 무늬, 착용 물품, 발견 장소처럼 기억나는 정보를 함께 입력할수록 가까운 결과를 먼저 보여드립니다.</span>
              <span className="md:hidden">품종, 털색, 무늬, 착용 물품, 발견 장소를 함께 입력해 보세요.</span>
            </>
          )}</p>
        </header>

        <AnimalSearchFilters filters={filters} onApply={handleFilterChange} onReset={resetFilters} />

        <section aria-labelledby="animal-search-results" className="mt-4 md:mt-12">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="animal-search-results" className="text-xl font-bold text-brand-ink dark:text-text-dark md:text-2xl">{resultTitle}</h2>
              {data && <p className="mt-1 text-xs text-brand-muted dark:text-gray-300 md:text-sm">{filters.noticeNo ? '입력한 공고번호와 정확히 일치하는 결과예요.' : sortCaption}</p>}
            </div>
            <label className="flex items-center gap-2 self-start sm:self-auto">
              <span className="sr-only">검색 결과 정렬</span>
              <select value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value, page: 0 })} className="h-10 min-w-[168px] rounded-xl border border-brand-border bg-white dark:bg-card-dark px-3 text-sm font-medium text-brand-ink dark:text-text-dark focus:border-brand-focus focus:outline-none focus:ring-2 focus:ring-brand-focus">
                {relevanceSearch && <option value={relevanceAnimalSearchSort}>관련도순</option>}
                {shelterContext && <option value="happenDate,desc">최근 접수순</option>}
                <option value="createdAt,desc">{shelterContext ? '최근 등록순' : '최근 접수순'}</option>
                <option value="happenDate,asc">오래 기다린 순</option>
                {noticeEndSort && <option value="noticeEndDate,asc">공고 종료 빠른 순</option>}
                <option value="age,asc">나이 어린순</option>
              </select>
            </label>
          </div>

          {isLoading && !data ? (
            <div aria-label="동물 검색 결과를 불러오는 중" className="grid gap-4 lg:grid-cols-2">
              {[0, 1, 2, 3].map((item) => <div key={item} className="h-[236px] animate-pulse rounded-2xl border border-brand-border bg-stone-50 dark:bg-stone-900 md:h-[252px]" />)}
            </div>
          ) : error ? (
            <div role="alert" className="rounded-2xl border border-[#f1c6c6] dark:border-gray-700 bg-[#fff8f8] dark:bg-red-950/20 px-6 py-12 text-center">
              <h3 className="text-lg font-bold text-[#7f1d1d] dark:text-red-300">검색 결과를 불러오지 못했습니다</h3>
              <p className="mt-2 text-sm text-brand-muted dark:text-gray-300">잠시 후 다시 시도해 주세요.</p>
              <button type="button" onClick={() => void refetch()} className="mt-5 h-11 rounded-xl bg-brand px-6 text-sm font-bold text-brand-contrast hover:bg-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-focus">다시 시도</button>
            </div>
          ) : animals.length === 0 ? (
            <div className="rounded-2xl border border-brand-border bg-stone-50 dark:bg-stone-900 px-6 py-14 text-center">
              <h3 className="text-lg font-bold text-brand-ink dark:text-text-dark">조건에 맞는 동물을 찾지 못했습니다</h3>
              <p className="mt-2 text-sm text-brand-muted dark:text-gray-300">검색어를 줄이거나 조건을 바꿔 보세요.</p>
              <button type="button" onClick={resetFilters} className="mt-5 h-11 rounded-xl border border-brand-border bg-white dark:bg-card-dark px-6 text-sm font-bold text-brand-accent">조건 초기화</button>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {animals.map((animal) => <AnimalSearchCard key={animal.id} animal={animal} searchReturnTo={searchReturnTo} />)}
            </div>
          )}

          {totalElements > maxAnimalSearchResults && <p className="mt-6 text-center text-xs leading-5 text-brand-muted dark:text-gray-300">공고 정보를 안정적으로 제공하기 위해 앞의 {maxAnimalSearchResults.toLocaleString()}마리까지 볼 수 있습니다. 조건을 좁히면 원하는 동물을 더 빠르게 찾을 수 있어요.</p>}
          {animals.length > 0 && <AnimalSearchPagination currentPage={currentPage} totalPages={totalPages} onPageChange={handlePageChange} />}
          {!shelterContext && <p className="mt-6 text-center text-xs text-brand-muted dark:text-gray-300 md:hidden">공고번호를 알고 있다면 검색칸에 그대로 넣어 보세요.</p>}
        </section>
      </main>
    </>
  );
}
