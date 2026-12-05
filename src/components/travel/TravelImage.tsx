import { useState } from 'react';
import { travelImageUrl } from '../../lib/travel';

export default function TravelImage({ url, title, eager = false }: {
  url: string | null; title: string; eager?: boolean;
}) {
  const source = travelImageUrl(url);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const visible = source && source !== failedSource;

  return (
    <figure className="w-full">
      {/* 3:2 like most provider photos (940x627), so a whole photo fills the frame without gray bands. */}
      <div className="aspect-[3/2] w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
        {visible ? (
          <img src={source} alt={`${title} 장소 사진`} width={900} height={600}
            loading={eager ? 'eager' : 'lazy'} decoding="async"
            referrerPolicy="no-referrer"
            // A faint pure black or white edge keeps bright skies from bleeding into the card.
            className="h-full w-full object-contain outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10" onError={() => setFailedSource(source)} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-gray-500 dark:text-gray-400">
            사진 준비 중
          </div>
        )}
      </div>
    </figure>
  );
}
