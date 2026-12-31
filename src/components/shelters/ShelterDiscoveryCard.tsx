import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { ShelterAnimalPreview, ShelterDiscovery } from '../../api/publicShelters.api';
import { shelterAnimalUrl, writeShelterDiscovery, type ShelterDiscoveryFilters } from '../../lib/shelterDiscovery';
import ShelterHistory from './ShelterHistory';
import { shelterDetailUrl } from '../../lib/shelterDetail';
import { readShelterView, saveShelterView } from '../../lib/shelterViewSnapshot';
import { buttonClass } from '../../lib/button';
import Button from '../common/Button';

function Preview({ animal, returnTo }: { animal: ShelterAnimalPreview; returnTo: string }) {
  const [failed, setFailed] = useState(false);
  return <Link to={`/animals/${animal.id}`} state={{ searchReturnTo: returnTo }} className="flex w-40 shrink-0 flex-col overflow-hidden rounded-lg border border-brand-border bg-white text-brand-ink dark:bg-gray-800 dark:text-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-focus md:w-auto md:flex-row">
    {animal.imageUrl && !failed ? <img src={animal.imageUrl} onError={() => setFailed(true)} alt={`${animal.breed || '동물'} 보호 사진`} loading="lazy" className="h-36 w-full object-cover md:h-36 md:w-32" />
      : <div className="flex h-36 w-full shrink-0 items-center justify-center bg-stone-100 text-xs text-brand-muted dark:bg-gray-700 md:w-32">사진 준비 중</div>}
    <div className="min-w-0 space-y-1 p-3"><p className="break-words text-sm font-bold">{animal.breed || ({ DOG: '개', CAT: '고양이', ETC: '기타 동물' }[animal.species] || '동물')}</p>
      <p className="text-xs text-brand-muted">{animal.birthYear ? `${animal.birthYear}년생` : '연령 미상'} · {animal.gender === 'MALE' ? '수컷' : animal.gender === 'FEMALE' ? '암컷' : '성별 미상'}</p>
      <p className="text-xs text-brand-muted">접수 <span className="whitespace-nowrap">{animal.happenDate}</span></p><p className="text-xs font-medium">보호중</p>
    </div>
  </Link>;
}

export default function ShelterDiscoveryCard({ shelter, filters }: { shelter: ShelterDiscovery; filters: ShelterDiscoveryFilters }) {
  const location = useLocation();
  const [historyOpen, setHistoryOpen] = useState(() => readShelterView(location.state?.shelterRestoreKey || location.key)?.expanded.includes(shelter.id) || false);
  const animalUrl = shelterAnimalUrl(shelter.id, filters);
  const detailUrl = shelterDetailUrl(shelter.careRegNo);
  const detailState = { shelterReturnKey: location.key, shelterReturnTo: `/shelters?${writeShelterDiscovery(filters)}` };
  const toggleHistory = () => {
    const open = !historyOpen;
    setHistoryOpen(open);
    const expanded = readShelterView(location.key)?.expanded || [];
    saveShelterView(location.key, { expanded: open ? [...new Set([...expanded, shelter.id])] : expanded.filter(id => id !== shelter.id) });
  };
  // 이름·지역에 맞지만 선택한 기간에 접수된 보호중 동물이 없는 보호소도 목록에 나온다(백엔드가 0마리로 보낸다).
  // 그때는 미리보기 대신 같은 자리를 회색 상자로 두고 알린다(Figma 104 B안, 2026-12-09 승인).
  const empty = shelter.protectedCount === 0;
  return <article className="rounded-xl border border-brand-border bg-white p-4 dark:bg-card-dark md:p-6">
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start"><div className="min-w-0">
      <p className="text-xs text-brand-muted dark:text-gray-300">{shelter.address || '주소 미등록'}</p>
      <h2 className="mt-2 break-words text-xl font-bold">{shelter.name}</h2>
      <p className={`mt-3 inline-block rounded-lg px-3 py-2 text-sm ${empty ? 'bg-stone-100 text-brand-muted dark:bg-stone-800' : 'bg-brand-soft text-brand-ink dark:border dark:border-accent-border-dark dark:text-gray-200'}`}>조건에 맞는 보호중 <strong>{shelter.protectedCount.toLocaleString()}마리</strong></p>
    </div><Link to={detailUrl} state={detailState} className="min-h-11 shrink-0 self-start py-3 text-sm underline-offset-4 hover:underline">보호소 상세 →</Link></div>
    {empty ? <div className="mb-2 mt-4 flex min-h-[120px] flex-col items-center justify-center gap-1 rounded-lg bg-stone-100 px-4 py-6 text-center dark:bg-stone-800 md:min-h-[146px]">
      <p className="break-keep text-sm font-medium">선택한 기간에 접수된 보호중 동물이 없어요.</p>
      <p className="break-keep text-xs leading-5 text-brand-muted">보호소 상세에서 전체 기간의 동물과 보호 현황을 볼 수 있어요.</p>
    </div> : <>
      <p className="mt-4 text-xs leading-5 text-brand-muted dark:text-gray-300">선택한 접수기간의 최근 동물 3마리를 미리 보여드려요. 상세에서 전체 기간의 동물과 보호 현황을 볼 수 있어요.</p>
      <div aria-label={`${shelter.name} 보호중 동물 미리보기`} className="mt-3 flex gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-3">{shelter.animals.map(animal => <Preview key={animal.id} animal={animal} returnTo={animalUrl} />)}</div>
    </>}
    <div className="mt-4 flex flex-col gap-3 sm:flex-row"><Link to={detailUrl} state={detailState} className={buttonClass()}>보호소 상세 보기 →</Link>
      <Button variant="secondary" aria-expanded={historyOpen} aria-controls={`shelter-history-${shelter.id}`} onClick={toggleHistory}>보호 현황 {historyOpen ? '접기 −' : '펼치기 +'}</Button></div>
    <div id={`shelter-history-${shelter.id}`}>{historyOpen && <ShelterHistory shelterId={shelter.id} />}</div>
  </article>;
}
