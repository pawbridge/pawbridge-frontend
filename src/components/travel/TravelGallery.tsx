import { useRef, useState } from 'react';
import { buttonClass } from '../../lib/button';
import type { TravelGalleryImage } from '../../lib/travel';

// Place detail photos (Figma 103). Photos stay whole (object-contain, provider watermark visible) in a 3:2 frame,
// the shape most provider photos have. Attribution lives once in the shared footer, so there is no caption here.
export default function TravelGallery({ images, title }: { images: TravelGalleryImage[]; title: string }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const count = images.length;
  const current = images[Math.min(index, count - 1)];
  const fail = (url: string) => setFailed(urls => new Set(urls).add(url));

  const select = (target: number) => {
    setIndex(target);
    thumbs.current[target]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // The paging button that becomes disabled would drop keyboard focus; hand it to the other one.
    if (target === count - 1 && document.activeElement === next.current) previous.current?.focus();
    if (target === 0 && document.activeElement === previous.current) next.current?.focus();
  };

  return (
    <div className="min-w-0">
      <div className="aspect-[3/2] w-full overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-800">
        {current && !failed.has(current.url) ? (
          <img key={current.url} src={current.url} alt={count > 1 ? `${title} 장소 사진 ${index + 1}` : `${title} 장소 사진`}
            width={900} height={600} loading="eager" decoding="async" referrerPolicy="no-referrer"
            className="h-full w-full object-contain" onError={() => fail(current.url)} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-gray-500 dark:text-gray-400">
            {current ? '사진을 불러오지 못했어요' : '사진 준비 중'}
          </div>
        )}
      </div>
      {count > 1 && (
        <>
          <ul aria-label="사진 고르기" className="-mx-1 mt-2 flex gap-2 overflow-x-auto p-1">
            {images.map((image, at) => (
              <li key={image.url} className="shrink-0">
                <button ref={element => { thumbs.current[at] = element; }} type="button" aria-label={`사진 ${at + 1} 보기`}
                  aria-current={at === index ? 'true' : undefined} onClick={() => select(at)}
                  className={`block aspect-[3/2] w-[72px] overflow-hidden rounded-lg bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-focus lg:w-[120px] dark:bg-gray-800 ${at === index ? 'border-2 border-text-light dark:border-text-dark' : 'border border-border-light dark:border-border-dark'}`}>
                  {!failed.has(image.thumbnailUrl) && (
                    <img src={image.thumbnailUrl} alt="" width={120} height={80} loading="lazy" decoding="async"
                      referrerPolicy="no-referrer" className="h-full w-full object-contain" onError={() => fail(image.thumbnailUrl)} />
                  )}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p aria-live="polite" className="text-sm font-medium text-gray-600 dark:text-gray-400">{`사진 ${index + 1} / ${count}`}</p>
            <div className="flex gap-2">
              {/* Shared Button look; a native button because focus is handed over by ref. */}
              <button ref={previous} type="button" className={buttonClass({ variant: 'secondary' })} disabled={index === 0} onClick={() => select(index - 1)}>이전 사진</button>
              <button ref={next} type="button" className={buttonClass({ variant: 'secondary' })} disabled={index === count - 1} onClick={() => select(index + 1)}>다음 사진</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
