import React from 'react';
import { Star } from 'lucide-react';
import { TOOL_GRADIENTS } from '../config/toolsConfig';
import { ToolItem } from '../types/tools';

interface GradientToolCardProps {
  tool: ToolItem;
  index: number;
  onSelect: (tool: ToolItem) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (toolId: string) => void;
}

export const GradientToolCard: React.FC<GradientToolCardProps> = ({
  tool,
  index,
  onSelect,
  isFavorite = false,
  onToggleFavorite,
}) => {
  const isFree = tool.group === 'free';
  const bg = tool.gradient || TOOL_GRADIENTS[index % TOOL_GRADIENTS.length];
  const ribbonLabel = tool.ribbonText || (isFree ? 'FREE TOOL' : 'PREMIUM');

  return (
    <div className="relative group h-[156px] transition-transform duration-150 hover:-translate-y-1">
      <button
        type="button"
        onClick={() => onSelect(tool)}
        style={{ background: bg }}
        className="relative overflow-hidden rounded-[18px] px-5 py-4 text-left text-white flex items-center gap-4 h-full w-full cursor-pointer shadow-sm group-hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#ffb347]"
      >
        {tool.isNew && (
          <span className="absolute top-2.5 left-2.5 bg-[#ffb347] text-[#3a2a00] text-[11px] font-bold px-2.5 py-0.5 rounded-[6px] tracking-wide">
            NEW
          </span>
        )}

        <span
          className={`absolute top-[13px] -right-[34px] rotate-45 text-[10px] font-bold px-[36px] py-[2px] tracking-wider ${
            isFree ? 'bg-[#0f2a5c] text-white' : 'bg-[#ffb347] text-[#3a2a00]'
          }`}
        >
          {ribbonLabel}
        </span>

        <div className="w-[56px] h-[56px] rounded-[14px] bg-white/20 grid place-items-center text-[28px] shrink-0 group-hover:scale-105 transition-transform">
          {tool.icon}
        </div>

        <div className="min-w-0 flex-1 pr-10 pt-2">
          <h3 className="m-0 mb-1.5 text-[17px] sm:text-[19px] font-bold leading-snug text-white line-clamp-2">
            {tool.title}
          </h3>
          <p className="m-0 text-[13.5px] sm:text-[14px] text-white/95 leading-snug line-clamp-2">
            {tool.subtitle}
          </p>
        </div>
      </button>

      {onToggleFavorite && (
        <button
          type="button"
          aria-label={isFavorite ? `Remove ${tool.title} from favourites` : `Add ${tool.title} to favourites`}
          title={isFavorite ? 'Remove favourite' : 'Add to favourites'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(tool.id);
          }}
          className={`absolute bottom-3 right-3 w-8 h-8 rounded-full grid place-items-center transition-colors cursor-pointer z-10 ${
            isFavorite
              ? 'bg-[#ffb347] text-[#3a2a00] shadow-sm'
              : 'bg-black/25 text-white/95 hover:bg-black/45'
          }`}
        >
          <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>
      )}
    </div>
  );
};

interface PdfToolCardProps {
  tool: ToolItem;
  onSelect: (tool: ToolItem) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (toolId: string) => void;
}

export const PdfToolCard: React.FC<PdfToolCardProps> = ({
  tool,
  onSelect,
  isFavorite = false,
  onToggleFavorite,
}) => {
  return (
    <div className="relative group h-[122px] transition-transform duration-150 hover:-translate-y-0.5">
      <button
        type="button"
        onClick={() => onSelect(tool)}
        className="bg-[var(--card)] border border-[var(--bd)] rounded-[18px] p-4 sm:p-5 flex items-center gap-3.5 text-left cursor-pointer group-hover:shadow-lg w-full h-full focus-visible:outline-2 focus-visible:outline-[#f57c00]"
      >
        <div
          className="w-[54px] h-[54px] rounded-[14px] grid place-items-center text-[27px] text-white shrink-0 group-hover:scale-105 transition-transform"
          style={{ backgroundColor: tool.accentColor || '#3b82f6' }}
        >
          {tool.icon}
        </div>
        <div className="min-w-0 flex-1 pr-10">
          <div className="font-bold text-[17px] sm:text-[18px] text-[var(--tx)] leading-tight mb-1 line-clamp-2">
            {tool.title}
          </div>
          <div className="text-[13.5px] sm:text-[14px] text-[var(--mut)] leading-snug line-clamp-2">
            {tool.subtitle}
          </div>
        </div>
      </button>

      {onToggleFavorite && (
        <button
          type="button"
          aria-label={isFavorite ? `Remove ${tool.title} from favourites` : `Add ${tool.title} to favourites`}
          title={isFavorite ? 'Remove favourite' : 'Add to favourites'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(tool.id);
          }}
          className={`absolute top-1/2 -translate-y-1/2 right-3 w-8 h-8 rounded-full grid place-items-center transition-colors cursor-pointer z-10 ${
            isFavorite
              ? 'bg-[#ffb347]/30 text-[#d97706]'
              : 'text-[var(--mut)] hover:text-[#f57c00]'
          }`}
        >
          <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>
      )}
    </div>
  );
};
