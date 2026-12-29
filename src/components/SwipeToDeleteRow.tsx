"use client";

import React, { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";

interface SwipeToDeleteRowProps {
  id: string;
  isOpen: boolean;
  onOpenChange: (id: string | null) => void;
  onDelete: () => void | Promise<void>;
  confirmMessage?: string;
  deleteLabel?: string;
  roundedClass?: string;
  children: React.ReactNode;
}

const ACTION_WIDTH = 82;

export function SwipeToDeleteRow({
  id,
  isOpen,
  onOpenChange,
  onDelete,
  confirmMessage,
  deleteLabel = "削除",
  roundedClass = "rounded-xl",
  children,
}: SwipeToDeleteRowProps) {
  const [offset, setOffset] = useState(isOpen ? -ACTION_WIDTH : 0);
  const [dragging, setDragging] = useState(false);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const baseOffsetRef = useRef(0);
  const axisLockRef = useRef<"none" | "x" | "y">("none");
  const didSwipeRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!dragging) {
      setOffset(isOpen ? -ACTION_WIDTH : 0);
    }
  }, [isOpen, dragging]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const target = e.target as HTMLElement;
    if (target.closest("input, select, textarea, [data-swipe-toggle]")) return;

    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    baseOffsetRef.current = isOpen ? -ACTION_WIDTH : 0;
    axisLockRef.current = "none";
    didSwipeRef.current = false;
    activePointerIdRef.current = e.pointerId;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;

    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (axisLockRef.current === "none") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        axisLockRef.current = "x";
        didSwipeRef.current = true;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture is unavailable
        }
      } else {
        axisLockRef.current = "y";
        return;
      }
    }

    if (axisLockRef.current !== "x") return;

    let next = baseOffsetRef.current + dx;
    if (next > 0) {
      next = 0;
    } else if (next < -ACTION_WIDTH) {
      // Soft resistance past the reveal threshold
      next = -ACTION_WIDTH + (next + ACTION_WIDTH) * 0.25;
      next = Math.max(-ACTION_WIDTH - 28, next);
    }
    setOffset(next);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;

    if (axisLockRef.current === "x") {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setDragging(false);
      if (offset <= -ACTION_WIDTH * 0.45) {
        setOffset(-ACTION_WIDTH);
        onOpenChange(id);
      } else {
        setOffset(0);
        if (isOpen) onOpenChange(null);
      }
    }
    axisLockRef.current = "none";
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didSwipeRef.current) {
      e.preventDefault();
      e.stopPropagation();
      didSwipeRef.current = false;
      return;
    }
    if (isOpen) {
      // Tapping an open row closes it instead of triggering selection
      e.preventDefault();
      e.stopPropagation();
      onOpenChange(null);
    }
  };

  const handleDeleteClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (confirmMessage && !window.confirm(confirmMessage)) {
      onOpenChange(null);
      return;
    }
    onOpenChange(null);
    void onDelete();
  };

  return (
    <div className={`relative overflow-hidden ${roundedClass} select-none`}>
      {/* Revealed Red Delete Action Behind the Row */}
      <div className="absolute inset-y-0 right-0 flex items-stretch justify-end bg-red-600">
        <button
          type="button"
          onClick={handleDeleteClick}
          style={{ width: `${ACTION_WIDTH}px` }}
          className="h-full flex flex-col items-center justify-center gap-0.5 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-[11px] font-bold cursor-pointer transition-colors"
          aria-label={deleteLabel}
        >
          <Trash2 className="w-4 h-4" />
          <span>{deleteLabel}</span>
        </button>
      </div>

      {/* Sliding Foreground Content */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClickCapture={handleClickCapture}
        style={{
          transform: `translate3d(${offset}px, 0, 0)`,
          transition: dragging
            ? "none"
            : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
          touchAction: "pan-y",
        }}
        className="relative z-10 bg-[var(--surface)]"
      >
        {children}
      </div>
    </div>
  );
}
