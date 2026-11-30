import { Link } from 'react-router-dom';
import ChevronRightIcon from '../../assets/icons/material-symbols/chevron_right.svg?react';
import { travelListPath, travelPlaceCountLabel, travelTotalPlaceCount } from '../../lib/travel';
import type { TravelRegion } from '../../types/travel.types';

// First screen of /travel (Figma 101 시안 A): every region as a card that opens its list.
export default function TravelRegionCards({ regions }: { regions: TravelRegion[] }) {
  const total = travelTotalPlaceCount(regions);
  return (
    <section aria-labelledby="travel-regions-title" className="space-y-4">
      <div>
        <h2 id="travel-regions-title" className="text-xl font-bold leading-7">지역을 골라 주세요</h2>
        {total !== null && <p className="mt-1 text-sm leading-5 text-gray-600 dark:text-gray-400">전국 {total.toLocaleString('ko-KR')}곳</p>}
      </div>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-4">
        {regions.map((region) => {
          const count = travelPlaceCountLabel(region.placeCount);
          return (
            <li key={region.code} className="min-w-0">
              <Link to={travelListPath(region.code)}
                className="flex h-full items-center gap-3 rounded-2xl border border-border-light bg-card-light px-4 py-4 transition-colors hover:border-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-focus lg:px-5 dark:border-border-dark dark:bg-card-dark dark:hover:border-brand">
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="break-keep text-base font-bold leading-6 [overflow-wrap:anywhere] lg:text-lg lg:leading-[26px]">{region.name}</span>
                  {count && <span className="text-sm leading-5 text-gray-600 dark:text-gray-400">{count}</span>}
                </span>
                <ChevronRightIcon aria-hidden="true" className="icon hidden text-xl leading-none text-gray-600 lg:inline-block dark:text-gray-400" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
