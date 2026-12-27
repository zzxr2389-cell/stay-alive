import { create } from "zustand";

export type Phase = "menu" | "select" | "intro" | "play" | "pause" | "dead" | "ending";

export type Note = { id: string; title: string; body: string };

export type CharacterId = "mara" | "leo";

type Hud = {
  phase: Phase;
  health: number;
  battery: number;
  objective: string;
  prompt: string;
  subtitle: string;
  toast: string;
  banner: string;
  items: string[];
  notes: Note[];
  flashOn: boolean;
  hasFlash: boolean;
  crouching: boolean;
  sprinting: boolean;
  nearThreat: boolean;
  braziers: number;
  character: CharacterId;
  sensitivity: number;
  volume: number;
  shadows: boolean;
  chapterDone: boolean;
  showNotes: boolean;
  showHelp: boolean;
  showSettings: boolean;
};

export const useHud = create<Hud>(() => ({
  phase: "menu",
  health: 100,
  battery: 100,
  objective: "Recoge la linterna del camino",
  prompt: "",
  subtitle: "",
  toast: "",
  banner: "",
  items: [],
  notes: [],
  flashOn: false,
  hasFlash: false,
  crouching: false,
  sprinting: false,
  nearThreat: false,
  braziers: 0,
  character: "mara",
  sensitivity: 0.0042,
  volume: 0.75,
  shadows: false,
  chapterDone: false,
  showNotes: false,
  showHelp: false,
  showSettings: false,
}));

export const dom = {
  compass: null as HTMLDivElement | null,
  hurt: null as HTMLDivElement | null,
  root: null as HTMLDivElement | null,
};

const KEY = "stay-alive-settings";

export function loadSettings() {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const s = JSON.parse(raw) as Partial<Hud>;
    useHud.setState({
      sensitivity: typeof s.sensitivity === "number" ? s.sensitivity : 0.0042,
      volume: typeof s.volume === "number" ? s.volume : 0.75,
      shadows: Boolean(s.shadows),
      character: s.character === "leo" ? "leo" : "mara",
      chapterDone: Boolean(s.chapterDone),
    });
  } catch {
    /* ignore broken saves */
  }
}

export function persistSettings() {
  if (typeof window === "undefined") return;
  const s = useHud.getState();
  localStorage.setItem(
    KEY,
    JSON.stringify({
      sensitivity: s.sensitivity,
      volume: s.volume,
      shadows: s.shadows,
      character: s.character,
      chapterDone: s.chapterDone,
    }),
  );
}
