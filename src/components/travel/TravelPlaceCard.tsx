import { Link } from 'react-router-dom';
import { travelCompanionBadges } from '../../lib/travel';
import type { TravelPlace, TravelRegion } from '../../types/travel.types';
import Badge from '../common/Badge';
import TravelImage from './TravelImage';

export default function TravelPlaceCard({ place, region, page = 0 }: { place: TravelPlace; region: TravelRegion; page?: number }) {
  const badges = travelCompanionBadges(place);
  return (
    <li className="min-w-0">
      <Link to={`/travel/${place.contentId}?areaCode=${region.code}${page > 0 ? `&page=${page + 1}` : ''}`}
        className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border-light bg-card-light transition-colors hover:border-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-focus dark:border-border-dark dark:bg-card-dark dark:hover:border-brand">
        <TravelImage url={place.imageUrl} title={place.title} />
        <div className="flex flex-1 flex-col items-start gap-2 p-4">
          {/* 고른 지역 이름은 모든 카드에 같아 빼고, 장소마다 다른 동반 구역과 견종 조건을 배지로 보인다. */}
          {badges.length > 0 && <span className="flex flex-wrap gap-2">{badges.map(label => <Badge key={label}>{label}</Badge>)}</span>}
          <h3 className="break-words text-lg font-bold leading-7">{place.title}</h3>
          <p className="mb-3 break-words text-sm leading-6 text-gray-600 dark:text-gray-400">{place.address || '주소 정보 확인 필요'}</p>
          <span className="mt-auto text-sm font-bold text-brand-accent dark:text-brand-accent">동반 조건 확인 <span aria-hidden="true">→</span></span>
        </div>
      </Link>
    </li>
  );
}
