"use client";

import { useEffect, useState } from "react";

const hasFiles = (event: DragEvent) =>
  event.dataTransfer?.types.includes("Files") ?? false;

/** Files from the computer are being dragged over the page, so the places that take them can show it. */
export function useFileDragging(): boolean {
  const [isDragging, setIsDragging] = useState(false);
  useEffect(() => {
    // Leaving a child fires too, so count how deep the pointer is.
    let depth = 0;
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setIsDragging(true);
    };
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setIsDragging(false);
    };
    // The drop may be taken and stopped by a place on the page, so listen before it.
    const end = () => {
      depth = 0;
      setIsDragging(false);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", end, true);
    window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", end, true);
      window.removeEventListener("dragend", end);
    };
  }, []);
  return isDragging;
}
