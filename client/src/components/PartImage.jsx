import { useState } from 'react';

export default function PartImage({
  src,
  alt = '',
  className = '',
  fallbackLabel = 'NO IMG',
}) {
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || failedSrc === src) {
    return (
      <div
        className={`${className} bg-gray-100 flex items-center justify-center text-[9px] font-mono uppercase text-gray-400 select-none overflow-hidden text-center px-1`}
        role="img"
        aria-label={alt || fallbackLabel}
      >
        {fallbackLabel}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setFailedSrc(src)}
    />
  );
}
