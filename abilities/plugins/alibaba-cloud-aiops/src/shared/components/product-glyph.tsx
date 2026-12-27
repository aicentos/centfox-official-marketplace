import type { ProductId } from "../../plugin-ids";

export type ProductGlyphId = ProductId | "overview" | "ai";

export interface ProductGlyphProps {
  product: ProductGlyphId;
  className?: string;
}

export function ProductGlyph({ product, className = "h-4 w-4" }: ProductGlyphProps) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };

  switch (product) {
    case "ai":
      return (
        <svg {...common}>
          <path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9z" />
          <path d="M18.5 15.5 19.2 17.8 21.5 18.5l-2.3.7-.7 2.3-.7-2.3-2.3-.7 2.3-.7z" />
        </svg>
      );
    case "overview":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "dms":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="5.5" rx="7.5" ry="3" />
          <path d="M4.5 5.5v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-6" />
          <path d="M4.5 11.5v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-6" />
        </svg>
      );
    case "oss":
      return (
        <svg {...common}>
          <path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z" />
          <path d="M4 8.5 12 13l8-4.5" />
          <path d="M12 13v7" />
        </svg>
      );
    case "ecs":
      return (
        <svg {...common}>
          <rect x="3.5" y="4.5" width="17" height="7" rx="2" />
          <rect x="3.5" y="12.5" width="17" height="7" rx="2" />
          <path d="M7 8h.01M7 16h.01M10 8h4M10 16h4" />
        </svg>
      );
    case "rds":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="5" rx="1.5" />
          <rect x="4" y="9.5" width="16" height="5" rx="1.5" />
          <rect x="4" y="15" width="16" height="5" rx="1.5" />
          <path d="M7.5 6.5h.01M7.5 12h.01M7.5 17.5h.01" />
        </svg>
      );
    case "sls":
      return (
        <svg {...common}>
          <path d="M5 6h14M5 10h10M5 14h14M5 18h8" />
          <circle cx="18.5" cy="10" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "ram":
      return (
        <svg {...common}>
          <path d="M12 3.5 19 6v5.5c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6z" />
          <path d="m9.2 12.2 2 2 3.7-4" />
        </svg>
      );
  }
}
