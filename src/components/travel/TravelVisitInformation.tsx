import { travelPhoneLink, travelVisitItems } from '../../lib/travel';
import type { TravelVisitInformation as VisitInformation } from '../../types/travel.types';

// Hours, fees, parking and contact under the pet conditions (Figma 103), in the same ruled list, two columns.
// Only filled items render. The collection date is not shown (body text carries no collection times).
// The pet list above has no closing rule and this section starts 32px below it, so the heading does not read as a list row.
export default function TravelVisitInformation({ information }: { information: VisitInformation | null | undefined }) {
  const items = travelVisitItems(information);
  return (
    <section aria-labelledby="travel-visit" className="mt-8">
      <h2 id="travel-visit" className="mb-2 text-xl font-bold leading-tight tracking-[-0.015em] sm:text-2xl sm:leading-tight">방문 정보</h2>
      {items.length ? (
        <>
          <dl className="grid grid-cols-2 border-t border-border-light dark:border-border-dark">
            {items.map(item => {
              const phone = item.label === '문의' ? travelPhoneLink(item.text) : null;
              return (
                <div key={`${item.label}-${item.text}`} className="min-w-0 border-b border-border-light py-4 odd:pr-6 dark:border-border-dark [&:nth-child(odd):last-child]:col-span-2">
                  <dt className="text-sm font-bold">{item.label}</dt>
                  <dd className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-gray-600 dark:text-gray-400">
                    {phone ? (
                      <>
                        {phone.before}
                        <a href={phone.href} className="rounded underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-focus">{phone.number}</a>
                        {phone.after}
                      </>
                    ) : item.text}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-400">운영 시간과 요금은 바뀔 수 있으니 방문 전 문의처에 확인해 주세요.</p>
        </>
      ) : (
        <p className="text-sm leading-6 text-gray-600 dark:text-gray-400">운영 시간·요금 정보가 아직 없어요. 방문 전 운영처에 확인해 주세요.</p>
      )}
    </section>
  );
}
