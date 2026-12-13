import { create } from "zustand";

import {
  type AmbientBackdropMode,
  DEFAULT_AMBIENT_BACKDROP_MODE,
  parseAmbientBackdropMode,
} from "./ambientBackdrop.logic";

const STORAGE_KEY = "w3:ambient-backdrop";

function readStoredMode(): AmbientBackdropMode {
  if (typeof window === "undefined") return DEFAULT_AMBIENT_BACKDROP_MODE;
  try {
    return parseAmbientBackdropMode(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_AMBIENT_BACKDROP_MODE;
  }
}

function persistMode(mode: AmbientBackdropMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

interface AmbientBackdropState {
  readonly mode: AmbientBackdropMode;
  readonly setMode: (mode: AmbientBackdropMode) => void;
}

export const useAmbientBackdropStore = create<AmbientBackdropState>((set) => ({
  mode: readStoredMode(),
  setMode: (mode) => {
    persistMode(mode);
    set({ mode });
  },
}));
