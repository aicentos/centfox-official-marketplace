import type { ReactElement } from "react";

export function LogoMark({ className = "size-8" }: { className?: string }): ReactElement {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="vt-brand-logo-gradient" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="512" y2="512">
          <stop stopColor="#FF7454" />
          <stop offset="0.5" stopColor="#FF2B83" />
          <stop offset="1" stopColor="#D900DE" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="104" fill="url(#vt-brand-logo-gradient)" />
      <g transform="translate(43.29 92.9) scale(2.16)" fill="#FFFFFF" fillRule="evenodd">
        <path d="M78.59 16.4C88.52 21.07 95.52 27.49 101 37C105.72 46.77 107.56 55.77 106.56 66.63C104.85 77.15 100.01 86.26 93.37 94.5C84.06 101.95 74.78 106.95 63 109C56.28 109.41 50.48 108.8 44 107C43.01 106.34 42.02 105.68 41 105C41 96.42 41 87.84 41 79C43.97 79.99 46.94 80.98 50 82C56.29 83.12 60.93 83.09 67 81C72.15 78.27 74.92 74.93 78 70C79.62 63.5 79.75 58 77.37 51.69C74.91 47.87 72.72 45.59 69 43C62.75 40.5 57.65 40.37 51 41C45.8 42.8 43.55 44.33 40.06 48.56C37.01 53.65 36.85 57.08 36.79 62.96C36.77 64.62 36.75 66.28 36.73 68C36.71 69.8 36.7 71.6 36.68 73.45C36.66 75.29 36.64 77.13 36.62 79.02C36.56 83.91 36.51 88.8 36.46 93.68C36.41 98.67 36.36 103.66 36.3 108.64C36.2 118.43 36.09 128.22 36 138C35.67 138.33 35.34 138.66 35 139C26.75 139 18.5 139 10 139C9 138 9 138 8.44 134.9C7.82 128.12 7.83 121.39 7.83 114.58C7.82 113.09 7.82 111.6 7.82 110.07C7.81 106.92 7.81 103.78 7.81 100.63C7.81 95.85 7.79 91.06 7.77 86.28C7.77 83.22 7.77 80.15 7.77 77.08C7.76 75.67 7.75 74.25 7.74 72.79C7.78 58.73 8.98 45.36 16.75 33.28C24.13 23.41 33.52 18.07 45 14C56.17 11.21 67.91 12.31 78.59 16.4Z" />
        <path d="M164.04 17.43C172.73 22.52 178.83 28.35 184 37C188.91 48 190.56 58.58 188.35 70.49C185.24 81.61 179.61 90.51 170.81 98C161.49 104.65 151.18 108.01 139.81 108.38C128.68 108.19 119.65 105.1 110.45 98.89C106.98 96.22 103.96 93.23 101 90C102.25 86.87 103.58 83.76 105 80.69C109.1 71.08 109.67 62.37 109 52C107.79 46.71 106.26 42.52 103.81 37.69C102 34 102 34 102 29C110.42 20.73 119.28 15.42 130.81 12.57C142.43 11.31 153.32 12.41 164.04 17.43ZM125 43C121.01 47.06 118.14 50.38 117 56C116.5 62.11 117.36 66.48 120 72C123.51 76.77 126.46 79.84 132 82C137.67 83.42 141.79 83.29 147.5 81.94C153.6 79.31 157.03 75.67 160.93 70.38C162.65 64.93 162.61 59.66 162 54C159.72 47.54 156.48 44.05 151 40C141.63 36.26 132.99 36.41 125 43Z" />
      </g>
    </svg>
  );
}

export type IconName =
  | "history"
  | "settings"
  | "copy"
  | "download"
  | "refresh"
  | "star"
  | "starOn"
  | "external"
  | "image"
  | "video"
  | "close"
  | "wrench"
  | "chevron"
  | "check"
  | "spark"
  | "play"
  | "home"
  | "plus"
  | "duplicate"
  | "arrowUp"
  | "arrowDown"
  | "trash"
  | "alignLeft"
  | "alignCenter"
  | "alignRight"
  | "help";

const PATHS: Record<IconName, ReactElement> = {
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08A1.7 1.7 0 0 0 8.98 19.36a1.7 1.7 0 0 0-1.87.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.62 15 1.7 1.7 0 0 0 3.08 14H3v-4h.08A1.7 1.7 0 0 0 4.64 8.98a1.7 1.7 0 0 0-.34-1.87l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.62 1.7 1.7 0 0 0 10 3.08V3h4v.08a1.7 1.7 0 0 0 1.02 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.38 9 1.7 1.7 0 0 0 20.92 10H21v4h-.08a1.7 1.7 0 0 0-1.52 1Z" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></>,
  refresh: <><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 21v-5h5" /><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" /></>,
  star: <path d="m12 3 2.7 5.47 6.03.88-4.36 4.25 1.03 6-5.4-2.84L6.6 19.6l1.03-6L3.27 9.35l6.03-.88Z" />,
  starOn: <path d="m12 3 2.7 5.47 6.03.88-4.36 4.25 1.03 6-5.4-2.84L6.6 19.6l1.03-6L3.27 9.35l6.03-.88Z" fill="currentColor" />,
  external: <><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
  video: <><path d="m23 7-7 5 7 5V7Z" /><rect x="1" y="5" width="15" height="14" rx="2" /></>,
  close: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  wrench: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  check: <path d="M20 6 9 17l-5-5" />,
  spark: <><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z" /></>,
  play: <path d="m8 5 11 7-11 7V5Z" />,
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9 21v-6h6v6" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  duplicate: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /><path d="M14 11v6" /><path d="M11 14h6" /></>,
  arrowUp: <><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></>,
  arrowDown: <><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></>,
  trash: <><path d="M3 6h18" /><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /></>,
  alignLeft: <><path d="M4 6h16" /><path d="M4 12h10" /><path d="M4 18h14" /></>,
  alignCenter: <><path d="M4 6h16" /><path d="M7 12h10" /><path d="M5 18h14" /></>,
  alignRight: <><path d="M4 6h16" /><path d="M10 12h10" /><path d="M6 18h14" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-.8.6-1.5 1.1-1.5 2.2" /><path d="M12 17h.01" /></>,
};

export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }): ReactElement {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
