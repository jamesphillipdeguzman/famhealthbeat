import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
  AlertCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import type { RecordAttachment } from '../types';

interface ImageLightboxProps {
  attachments: RecordAttachment[];
  initialIndex: number;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  attachments,
  initialIndex,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const current = attachments[index];

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSignedUrl(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });

    if (!current) return;

    api
      .getSignedImageUrl(current.id)
      .then((res) => {
        if (active) setSignedUrl(res.url);
      })
      .catch((err) => {
        if (active) setError((err as Error).message || 'Failed to load private image.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [current]);

  if (!current) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col select-none">
      <div className="flex items-center justify-between px-4 py-3 text-white border-b border-slate-800">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">
            {current.caption || `Medical Attachment (${index + 1}/${attachments.length})`}
          </p>
          <p className="text-[11px] text-slate-400">
            Authenticated 15-minute expiring link
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
            className="p-2 rounded-lg hover:bg-slate-800 cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs w-12 text-center">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, z + 0.25))}
            className="p-2 rounded-lg hover:bg-slate-800 cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-800 cursor-pointer"
            aria-label="Close viewer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 relative overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing"
        onMouseDown={(e) => {
          setDragging(true);
          setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }}
        onMouseMove={(e) => {
          if (!dragging) return;
          setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
        }}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
      >
        {loading && (
          <div className="flex flex-col items-center gap-2 text-slate-300">
            <Loader2 className="w-8 h-8 animate-spin" />
            <span className="text-xs">Authorizing private image…</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 text-rose-300 bg-rose-950/60 border border-rose-800 rounded-xl px-4 py-3 text-sm">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        )}

        {signedUrl && !loading && (
          <img
            src={signedUrl}
            alt={current.caption || 'Private medical image'}
            draggable={false}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
            className="max-h-[85vh] max-w-[92vw] object-contain transition-transform duration-75"
          />
        )}

        {attachments.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setIndex((i) => (i - 1 + attachments.length) % attachments.length)
              }
              className="absolute left-3 p-2.5 rounded-full bg-slate-900/80 text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Previous image"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setIndex((i) => (i + 1) % attachments.length)}
              className="absolute right-3 p-2.5 rounded-full bg-slate-900/80 text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Next image"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
