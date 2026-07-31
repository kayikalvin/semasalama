import { useState, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';

const SNAP_PEEK = 80;
const SNAP_HALF = '45vh';
const SNAP_FULL = '85vh';

export default function BottomSheet({ children, collapsed, onToggle }) {
  const [sheetHeight, setSheetHeight] = useState(collapsed ? SNAP_PEEK : SNAP_HALF);
  const constraintsRef = useRef(null);
  const dragStartY = useRef(0);

  const handleDragStart = useCallback((_, info) => {
    dragStartY.current = info.point.y;
  }, []);

  const handleDragEnd = useCallback((_, info) => {
    const velocity = info.velocity.y;
    const offset = info.offset.y;
    const currentPx = typeof sheetHeight === 'string'
      ? (parseFloat(sheetHeight) / 100) * window.innerHeight
      : sheetHeight;

    let target;
    if (velocity > 500) {
      target = currentPx > window.innerHeight * 0.4 ? SNAP_HALF : SNAP_PEEK;
    } else if (velocity < -500) {
      target = currentPx < window.innerHeight * 0.5 ? SNAP_HALF : SNAP_FULL;
    } else if (offset > 50) {
      target = currentPx > window.innerHeight * 0.4 ? SNAP_HALF : SNAP_PEEK;
    } else if (offset < -50) {
      target = currentPx < window.innerHeight * 0.5 ? SNAP_HALF : SNAP_FULL;
    } else {
      target = sheetHeight;
    }

    setSheetHeight(target);
    if (target === SNAP_PEEK) onToggle?.(true);
  }, [sheetHeight, onToggle]);

  const snapTo = (pos) => {
    setSheetHeight(pos);
    if (pos === SNAP_PEEK) onToggle?.(true);
    else if (pos === SNAP_HALF || pos === SNAP_FULL) onToggle?.(false);
  };

  return (
    <motion.div
      ref={constraintsRef}
      className="lg:hidden fixed bottom-0 left-0 right-0 z-[9997]"
      style={{ height: sheetHeight }}
      animate={{ height: sheetHeight }}
      transition={{ type: 'spring', damping: 30, stiffness: 300 }}
    >
      {/* Drag handle — thicker for mobile touch */}
      <div
        className="absolute top-0 left-0 right-0 h-10 flex items-center justify-center cursor-grab active:cursor-grabbing z-10 touch-none select-none"
        onPointerDown={(e) => {
          const target = e.currentTarget.parentElement;
          if (target) {
            target.style.transition = 'none';
            const handleDrag = (ev) => {
              const dy = ev.clientY - e.clientY;
              const newH = Math.max(SNAP_PEEK, Math.min(window.innerHeight * 0.9,
                parseFloat(getComputedStyle(target).height) + dy));
              target.style.height = `${newH}px`;
            };
            const handleUp = () => {
              target.style.transition = '';
              const curr = parseFloat(target.style.height);
              let snap;
              if (curr < window.innerHeight * 0.2) snap = SNAP_PEEK;
              else if (curr < window.innerHeight * 0.6) snap = SNAP_HALF;
              else snap = SNAP_FULL;
              setSheetHeight(snap);
              if (snap === SNAP_PEEK) onToggle?.(true);
              else onToggle?.(false);
              document.removeEventListener('pointermove', handleDrag);
              document.removeEventListener('pointerup', handleUp);
            };
            document.addEventListener('pointermove', handleDrag);
            document.addEventListener('pointerup', handleUp);
          }
        }}
      >
        <div className="w-10 h-1 rounded-full bg-white/[0.15]" />
      </div>

      {/* Quick snap buttons */}
      <div className="absolute top-6 right-3 flex gap-1 z-10">
        {[
          { h: SNAP_PEEK, label: 'Hide' },
          { h: SNAP_HALF, label: 'Half' },
          { h: SNAP_FULL, label: 'Full' },
        ].map((s) => (
          <button
            key={s.label}
            onClick={() => snapTo(s.h)}
            className={`text-[9px] px-1.5 py-0.5 rounded ${
              sheetHeight === s.h ? 'bg-white/[0.1] text-gray-300' : 'bg-white/[0.04] text-gray-600'
            } hover:bg-white/[0.08] transition-colors`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="h-full pt-8 overflow-hidden rounded-t-2xl border-t border-white/[0.06] bg-gray-950 shadow-2xl">
        <div className="h-full overflow-y-auto">
          {children}
        </div>
      </div>
    </motion.div>
  );
}
