/** Uygulama simgesi ("Yüzde"). Çizimin kaynağı: assets/icon.svg */
export function AppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="app-icon-zemin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8C6BFF" />
          <stop offset="1" stopColor="#4A24DB" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="230" fill="url(#app-icon-zemin)" />
      <path
        d="M724 268 300 756M228 340a104 104 0 1 0 208 0a104 104 0 1 0-208 0"
        fill="none"
        stroke="#fff"
        strokeWidth="64"
        strokeLinecap="round"
      />
      <circle cx="694" cy="684" r="136" fill="#FFB13D" />
    </svg>
  );
}
