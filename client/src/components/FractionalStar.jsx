export default function FractionalStar({ fillPercent = 0, className = 'w-3.5 h-3.5' }) {
  const clamped = Math.max(0, Math.min(100, fillPercent));

  return (
    <span className={`relative inline-block shrink-0 ${className}`} aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
        strokeLinejoin="miter"
        className="w-full h-full text-gray-300 block"
      >
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>

      {clamped > 0 && (
        <span
          className="absolute inset-y-0 left-0 overflow-hidden block"
          style={{ width: `${clamped}%` }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="square"
            strokeLinejoin="miter"
            className={`${className} text-black block max-w-none`}
          >
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
        </span>
      )}
    </span>
  );
}
