import React, { useEffect, useState } from 'react';

export type SearchSceneMode = 'spring' | 'rain' | 'stars' | 'snow';

const SCENE_SEQUENCE: SearchSceneMode[] = ['spring', 'stars', 'rain', 'snow'];
const SCENE_DURATION_MS = 18000;
const SESSION_START_MS = Date.now();

function getAutoSceneNow(): SearchSceneMode {
  const elapsed = Math.max(0, Date.now() - SESSION_START_MS);
  const idx = Math.floor(elapsed / SCENE_DURATION_MS) % SCENE_SEQUENCE.length;
  return SCENE_SEQUENCE[idx];
}

/**
 * Shared auto-cycling ambient scene hook so the full-page backdrop
 * and the search bar always transition smoothly in sync.
 */
export function useAutoAmbientScene(): SearchSceneMode {
  const [scene, setScene] = useState<SearchSceneMode>(getAutoSceneNow);

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = getAutoSceneNow();
      setScene((prev) => (prev === next ? prev : next));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return scene;
}

const PageButterfly: React.FC<{
  className: string;
  wingTop: string;
  wingBottom: string;
  bodyColor: string;
  sizeClass?: string;
  slow?: boolean;
}> = ({ className, wingTop, wingBottom, bodyColor, sizeClass = 'w-6 h-5 sm:w-7 sm:h-6', slow }) => (
  <span className={`absolute pointer-events-none ${className} ${slow ? 'kaajer-butterfly-wing-slow' : ''}`}>
    <svg
      viewBox="0 0 28 24"
      className={`${sizeClass} drop-shadow-[0_2px_4px_rgba(15,42,92,0.16)]`}
      fill="none"
    >
      <g className="kaajer-butterfly-wing-l">
        <path
          d="M14 11C10.5 4.2 3.2 2.4 2.4 7.6C1.8 11.4 6.8 13.8 13.2 12.6"
          fill={wingTop}
          fillOpacity="0.78"
        />
        <path
          d="M13.5 13C8.5 12.8 4.4 15.6 5.8 19C7 21.8 11.8 20 13.6 14.4"
          fill={wingBottom}
          fillOpacity="0.72"
        />
      </g>
      <g className="kaajer-butterfly-wing-r">
        <path
          d="M14 11C17.5 4.2 24.8 2.4 25.6 7.6C26.2 11.4 21.2 13.8 14.8 12.6"
          fill={wingTop}
          fillOpacity="0.78"
        />
        <path
          d="M14.5 13C19.5 12.8 23.6 15.6 22.2 19C21 21.8 16.2 20 14.4 14.4"
          fill={wingBottom}
          fillOpacity="0.72"
        />
      </g>
      <ellipse cx="14" cy="12.5" rx="1.1" ry="4.2" fill={bodyColor} fillOpacity="0.82" />
      <path
        d="M13.4 8.5C12.4 6.6 11.2 5.7 10.2 5.4M14.6 8.5C15.6 6.6 16.8 5.7 17.8 5.4"
        stroke={bodyColor}
        strokeWidth="0.85"
        strokeLinecap="round"
        strokeOpacity="0.8"
      />
    </svg>
  </span>
);

const PageFlower: React.FC<{
  left: string;
  size: number;
  petalColor: string;
  centerColor: string;
  duration: string;
  delay: string;
}> = ({ left, size, petalColor, centerColor, duration, delay }) => (
  <span
    className="kaajer-page-flower"
    style={{
      left,
      animationDuration: duration,
      animationDelay: delay,
    }}
  >
    <svg width={size} height={size} viewBox="0 0 24 24" className="drop-shadow-[0_1px_2px_rgba(15,42,92,0.1)]">
      <ellipse cx="12" cy="6.2" rx="3.2" ry="4.8" fill={petalColor} fillOpacity="0.74" />
      <ellipse cx="17.5" cy="10.2" rx="3.2" ry="4.8" transform="rotate(72 17.5 10.2)" fill={petalColor} fillOpacity="0.72" />
      <ellipse cx="15.4" cy="16.8" rx="3.2" ry="4.8" transform="rotate(144 15.4 16.8)" fill={petalColor} fillOpacity="0.74" />
      <ellipse cx="8.6" cy="16.8" rx="3.2" ry="4.8" transform="rotate(216 8.6 16.8)" fill={petalColor} fillOpacity="0.7" />
      <ellipse cx="6.5" cy="10.2" rx="3.2" ry="4.8" transform="rotate(288 6.5 10.2)" fill={petalColor} fillOpacity="0.72" />
      <circle cx="12" cy="12" r="2.7" fill={centerColor} fillOpacity="0.82" />
    </svg>
  </span>
);

const PAGE_FLOWERS = [
  { left: '4%', size: 16, petalColor: '#f9a8d4', centerColor: '#fbbf24', duration: '15s', delay: '0s' },
  { left: '12%', size: 13, petalColor: '#bae6fd', centerColor: '#f59e0b', duration: '18s', delay: '3.2s' },
  { left: '22%', size: 15, petalColor: '#fde68a', centerColor: '#f97316', duration: '16.5s', delay: '6.4s' },
  { left: '35%', size: 12, petalColor: '#ddd6fe', centerColor: '#facc15', duration: '19s', delay: '1.8s' },
  { left: '48%', size: 14, petalColor: '#fbcfe8', centerColor: '#f59e0b', duration: '17s', delay: '8.2s' },
  { left: '61%', size: 13, petalColor: '#a5f3fc', centerColor: '#fb923c', duration: '16s', delay: '4.5s' },
  { left: '72%', size: 16, petalColor: '#f9a8d4', centerColor: '#fbbf24', duration: '17.5s', delay: '2.1s' },
  { left: '83%', size: 14, petalColor: '#fde68a', centerColor: '#f97316', duration: '15.8s', delay: '7.4s' },
  { left: '92%', size: 15, petalColor: '#c4b5fd', centerColor: '#facc15', duration: '18.2s', delay: '5s' },
  { left: '96%', size: 12, petalColor: '#bae6fd', centerColor: '#fb923c', duration: '14.6s', delay: '9.3s' },
];

const PAGE_RAIN = Array.from({ length: 20 }).map((_, i) => ({
  left: `${(i * 5.2 + 2) % 98}%`,
  height: `${18 + (i % 4) * 7}px`,
  duration: `${1.05 + (i % 5) * 0.16}s`,
  delay: `${(i * 0.37) % 2.4}s`,
}));

const PAGE_STARS = [
  { left: '6%', top: '16%', size: 14, color: '#f59e0b', dur: '2.8s', delay: '0s' },
  { left: '15%', top: '38%', size: 11, color: '#38bdf8', dur: '3.4s', delay: '0.7s' },
  { left: '24%', top: '72%', size: 13, color: '#a78bfa', dur: '2.9s', delay: '1.2s' },
  { left: '34%', top: '20%', size: 10, color: '#fbbf24', dur: '3.2s', delay: '0.4s' },
  { left: '44%', top: '52%', size: 13, color: '#60a5fa', dur: '2.6s', delay: '1.5s' },
  { left: '53%', top: '14%', size: 12, color: '#f472b6', dur: '3.5s', delay: '0.9s' },
  { left: '62%', top: '78%', size: 14, color: '#fbbf24', dur: '2.7s', delay: '0.2s' },
  { left: '70%', top: '30%', size: 11, color: '#38bdf8', dur: '3.1s', delay: '1.8s' },
  { left: '79%', top: '62%', size: 15, color: '#a78bfa', dur: '2.5s', delay: '0.6s' },
  { left: '87%', top: '18%', size: 12, color: '#f59e0b', dur: '3.3s', delay: '1.1s' },
  { left: '93%', top: '46%', size: 13, color: '#f472b6', dur: '2.8s', delay: '1.4s' },
  { left: '9%', top: '84%', size: 12, color: '#60a5fa', dur: '3.0s', delay: '2.0s' },
  { left: '48%', top: '86%', size: 10, color: '#fbbf24', dur: '2.9s', delay: '0.8s' },
  { left: '89%', top: '82%', size: 12, color: '#38bdf8', dur: '3.4s', delay: '1.6s' },
];

const PAGE_SNOW = Array.from({ length: 16 }).map((_, i) => ({
  left: `${(i * 6.3 + 3) % 97}%`,
  size: 11 + (i % 4) * 3,
  duration: `${7 + (i % 5) * 1.4}s`,
  delay: `${(i * 0.9) % 7}s`,
}));

export const GlobalAmbientBackdrop: React.FC = () => {
  const scene = useAutoAmbientScene();

  return (
    <div
      aria-hidden="true"
      className="kaajer-global-ambient fixed inset-0 pointer-events-none overflow-hidden z-[20] print:hidden select-none"
    >
      {/* Spring: Tiny Butterflies & Pastel Flowers across the entire page */}
      <div
        className={`absolute inset-0 transition-opacity duration-1000 ${
          scene === 'spring' ? 'opacity-65 dark:opacity-55' : 'opacity-0'
        }`}
      >
        {PAGE_FLOWERS.map((fl, i) => (
          <PageFlower key={i} {...fl} />
        ))}

        <PageButterfly
          className="kaajer-page-bfly-1"
          wingTop="#60a5fa"
          wingBottom="#a78bfa"
          bodyColor="#1e3a8a"
        />
        <PageButterfly
          className="kaajer-page-bfly-2"
          wingTop="#fb923c"
          wingBottom="#fbbf24"
          bodyColor="#7c2d12"
          slow
        />
        <PageButterfly
          className="kaajer-page-bfly-3"
          wingTop="#f472b6"
          wingBottom="#c084fc"
          bodyColor="#581c87"
          sizeClass="w-5 h-4 sm:w-6 sm:h-5"
        />
        <PageButterfly
          className="kaajer-page-bfly-4 hidden sm:block"
          wingTop="#34d399"
          wingBottom="#38bdf8"
          bodyColor="#065f46"
          slow
        />
      </div>

      {/* Rain: Gentle diagonal raindrops across the page */}
      <div
        className={`absolute inset-0 transition-opacity duration-1000 ${
          scene === 'rain' ? 'opacity-55 dark:opacity-45' : 'opacity-0'
        }`}
      >
        {PAGE_RAIN.map((drop, i) => (
          <span
            key={i}
            className="kaajer-page-raindrop"
            style={{
              left: drop.left,
              height: drop.height,
              animationDuration: drop.duration,
              animationDelay: drop.delay,
            }}
          />
        ))}
      </div>

      {/* Stars: Soft twinkling pastel stars */}
      <div
        className={`absolute inset-0 transition-opacity duration-1000 ${
          scene === 'stars' ? 'opacity-65 dark:opacity-70' : 'opacity-0'
        }`}
      >
        {PAGE_STARS.map((st, i) => (
          <span
            key={i}
            className="kaajer-star"
            style={{
              left: st.left,
              top: st.top,
              animationDuration: st.dur,
              animationDelay: st.delay,
            }}
          >
            <svg width={st.size} height={st.size} viewBox="0 0 24 24" fill={st.color}>
              <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
            </svg>
          </span>
        ))}
      </div>

      {/* Snow: Calm drifting snowflakes */}
      <div
        className={`absolute inset-0 transition-opacity duration-1000 ${
          scene === 'snow' ? 'opacity-65 dark:opacity-55' : 'opacity-0'
        }`}
      >
        {PAGE_SNOW.map((sn, i) => (
          <span
            key={i}
            className="kaajer-page-snowflake text-sky-400/80 dark:text-sky-100/85"
            style={{
              left: sn.left,
              fontSize: sn.size,
              animationDuration: sn.duration,
              animationDelay: sn.delay,
            }}
          >
            ❄
          </span>
        ))}
      </div>
    </div>
  );
};
