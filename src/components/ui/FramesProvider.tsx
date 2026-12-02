"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Frame } from "@/lib/frame";

/** Кадры фото, поправленные в админке («Фото»), — поверх кадров из data/photo-crops.ts */
const FramesContext = createContext<Record<string, Frame>>({});

export function FramesProvider({ frames, children }: { frames: Record<string, Frame>; children: ReactNode }) {
  return <FramesContext.Provider value={frames}>{children}</FramesContext.Provider>;
}

export const useFrames = () => useContext(FramesContext);
