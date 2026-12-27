import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  ArrowDownToLine,
  Backpack,
  BookOpen,
  Flashlight,
  Footprints,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Settings,
  X,
} from "lucide-react";
import { commands, input } from "@/game/input";
import { getAudio } from "@/game/audio";
import { dom, loadSettings, persistSettings, useHud, type CharacterId } from "@/game/store";

const audio = getAudio();

export function StayAlive() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hud = useHud();

  useEffect(() => {
    loadSettings();
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cleanup = () => {};
    let cancel = false;
    void import("@/game/sim").then((mod) => {
      if (cancel || !canvasRef.current) return;
      cleanup = mod.mountGame(canvasRef.current);
    });
    return () => {
      cancel = true;
      cleanup();
    };
  }, []);

  return (
    <div ref={(node) => { dom.root = node; }} className="game-root relative h-full w-full overflow-hidden bg-bg text-fg">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="vignette pointer-events-none absolute inset-0" />
      <div ref={(node) => { dom.hurt = node; }} className="pointer-events-none absolute inset-0 bg-blood" style={{ opacity: 0 }} />

      {hud.phase === "menu" && <Menu />}
      {hud.phase === "select" && <Select />}
      {(hud.phase === "intro" || hud.banner) && <Intro />}
      {(hud.phase === "play") && <PlayHud />}
      {hud.phase === "pause" && <PauseMenu />}
      {hud.phase === "dead" && <Dead />}
      {hud.phase === "ending" && <Ending />}
      {hud.showHelp && <Help />}
      {hud.showSettings && <SettingsPanel />}
      {hud.showNotes && <Notes />}
    </div>
  );
}

function Menu() {
  const done = useHud((s) => s.chapterDone);
  return (
    <div className="absolute inset-0 flex flex-col justify-end">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-bg via-bg to-transparent" />
      <div className="safe-bottom relative z-10 mx-auto w-full max-w-md px-5 pb-8">
        <p className="font-display text-xs uppercase tracking-widest text-ember">Capítulo I</p>
        <h1 className="font-display text-5xl leading-none text-fg">Stay Alive</h1>
        <p className="mt-3 max-w-sm text-muted">Si mueres en el juego, mueres de verdad.</p>
        {done && <p className="mt-2 text-sm text-ember">Capítulo completado. La consola sigue encendida.</p>}
        <div className="mt-6 flex flex-col gap-3">
          <button className="h-12 rounded-xl bg-ember font-medium text-bg" onClick={() => { audio.ensure(); useHud.setState({ phase: "select", showHelp: false, showSettings: false }); }}>
            Jugar
          </button>
          <button className="h-12 rounded-xl border border-border bg-surface font-medium" onClick={() => { audio.ensure(); useHud.setState({ showHelp: true }); }}>
            Cómo se juega
          </button>
          <button className="h-12 rounded-xl border border-border bg-surface font-medium" onClick={() => useHud.setState({ showSettings: true })}>
            Ajustes
          </button>
        </div>
      </div>
    </div>
  );
}

function Select() {
  return (
    <div className="absolute inset-0 flex items-end bg-bg/40">
      <div className="safe-bottom mx-auto w-full max-w-md px-5 pb-8">
        <p className="font-display text-xs uppercase tracking-widest text-ember">Elige superviviente</p>
        <h2 className="font-display text-3xl">¿Quién pulsó start?</h2>
        <div className="mt-5 grid gap-3">
          <CharCard id="mara" name="Mara Voss" detail="Chaqueta azul, cabello corto. Encontró el juego en un mercadillo." />
          <CharCard id="leo" name="Leo Ibarra" detail="Sudadera gris. Dijo que la leyenda era solo un mito." />
        </div>
        <button className="mt-4 h-11 text-sm text-muted" onClick={() => useHud.setState({ phase: "menu" })}>
          Volver
        </button>
      </div>
    </div>
  );
}

function CharCard({ id, name, detail }: { id: CharacterId; name: string; detail: string }) {
  return (
    <button
      className="rounded-xl border border-border bg-surface p-4 text-left"
      onClick={() => {
        audio.ensure();
        useHud.setState({ character: id });
        persistSettings();
        commands.startIntro = true;
      }}
    >
      <span className="font-display text-xl">{name}</span>
      <span className="mt-1 block text-sm text-muted">{detail}</span>
    </button>
  );
}

function Intro() {
  const banner = useHud((s) => s.banner);
  const subtitle = useHud((s) => s.subtitle);
  const phase = useHud((s) => s.phase);
  if (phase !== "intro" && !banner) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
      {banner && <p className="font-display text-4xl tracking-widest text-fg">{banner}</p>}
      {subtitle && phase === "intro" && <p className="mt-6 max-w-md text-lg text-fg">{subtitle}</p>}
      {phase === "intro" && (
        <button
          className="pointer-events-auto mt-8 h-11 rounded-full border border-border bg-surface px-5 text-sm"
          onClick={() => { commands.skipIntro = true; }}
        >
          Saltar intro
        </button>
      )}
    </div>
  );
}

function PlayHud() {
  const hud = useHud();
  return (
    <div className="absolute inset-0" onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookUp} onPointerCancel={lookUp}>
      <div className="safe-top pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-3">
        <div className="max-w-[70%]">
          <p className="text-xs uppercase tracking-widest text-ember">Objetivo</p>
          <p className="text-sm leading-snug text-fg">{hud.objective}</p>
          <div className="mt-2 h-2 w-36 overflow-hidden rounded-full bg-surface">
            <div className={hud.health < 35 ? "h-full bg-blood" : "h-full bg-ember"} style={{ width: `${hud.health}%` }} />
          </div>
          {hud.hasFlash && (
            <div className="mt-1 h-1 w-36 overflow-hidden rounded-full bg-surface">
              <div className="h-full bg-fg" style={{ width: `${hud.battery}%` }} />
            </div>
          )}
          {hud.toast && <p className="mt-2 max-w-xs text-xs text-muted">{hud.toast}</p>}
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <div ref={(n) => { dom.compass = n; }} className="grid h-11 w-11 place-items-center rounded-full border border-border bg-surface text-ember">
            <span className="block h-4 w-1 rounded-full bg-ember" />
          </div>
          <IconButton label="Notas" onClick={() => useHud.setState({ showNotes: true })}>
            <Backpack />
          </IconButton>
          <IconButton label="Pausa" onClick={() => useHud.setState({ phase: "pause" })}>
            <Pause />
          </IconButton>
        </div>
      </div>

      {hud.subtitle && hud.phase === "play" && (
        <p className="pointer-events-none absolute inset-x-6 bottom-40 text-center text-sm leading-snug text-fg">{hud.subtitle}</p>
      )}
      {hud.prompt && (
        <p className="pointer-events-none absolute inset-x-0 bottom-36 text-center text-sm text-ember">
          {hud.prompt}
          <span className="ml-2 hidden text-muted md:inline">E</span>
        </p>
      )}

      <Joystick />
      <div className="safe-bottom pointer-events-none absolute bottom-4 right-3 flex flex-col gap-2">
        <HoldButton label="Correr" pressed={hud.sprinting} onHold={(v) => { input.sprintHeld = v; }}>
          <Footprints />
        </HoldButton>
        <ToggleButton label="Agachar" pressed={hud.crouching} onClick={() => { input.crouchToggle = true; }}>
          <ArrowDownToLine />
        </ToggleButton>
        <ToggleButton label="Linterna" pressed={hud.flashOn} onClick={() => { input.flashToggle = true; }}>
          <Flashlight />
        </ToggleButton>
        <ToggleButton label="Usar" pressed={Boolean(hud.prompt)} onClick={() => { input.interact = true; }}>
          <Hand />
        </ToggleButton>
      </div>
      <p className="pointer-events-none absolute bottom-4 left-1/2 hidden -translate-x-1/2 text-xs text-muted md:block">
        WASD mirar con el ratón · Mayús correr · C agachar · F luz · E usar
      </p>
    </div>
  );
}

const lookPtr = { id: -1, x: 0, y: 0 };

function lookDown(e: ReactPointerEvent) {
  if ((e.target as HTMLElement).closest("[data-control]")) return;
  lookPtr.id = e.pointerId;
  lookPtr.x = e.clientX;
  lookPtr.y = e.clientY;
}
function lookMove(e: ReactPointerEvent) {
  if (lookPtr.id !== e.pointerId) return;
  input.lookDx += e.clientX - lookPtr.x;
  input.lookDy += e.clientY - lookPtr.y;
  lookPtr.x = e.clientX;
  lookPtr.y = e.clientY;
}
function lookUp(e: ReactPointerEvent) {
  if (lookPtr.id === e.pointerId) lookPtr.id = -1;
}

function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pid = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const max = 46;
  function end() {
    pid.current = null;
    setKnob({ x: 0, y: 0 });
    input.stickX = 0;
    input.stickY = 0;
  }
  return (
    <div
      data-control
      className="safe-bottom pointer-events-auto absolute bottom-4 left-4 grid h-28 w-28 place-items-center rounded-full border border-border bg-surface/80"
      onPointerDown={(e) => {
        e.stopPropagation();
        pid.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        origin.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (pid.current !== e.pointerId) return;
        const dx = e.clientX - origin.current.x;
        const dy = e.clientY - origin.current.y;
        const len = Math.hypot(dx, dy) || 1;
        const k = Math.min(max, len);
        const nx = (dx / len) * k;
        const ny = (dy / len) * k;
        setKnob({ x: nx, y: ny });
        input.stickX = nx / max;
        input.stickY = -ny / max;
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="h-12 w-12 rounded-full bg-fg/80" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

function IconButton({ children, label, onClick }: { children: ReactNode; label: string; onClick: () => void }) {
  return (
    <button data-control aria-label={label} className="grid h-11 w-11 place-items-center rounded-full border border-border bg-surface text-fg" onClick={onClick}>
      <span className="h-5 w-5">{children}</span>
    </button>
  );
}

function HoldButton({ children, label, pressed, onHold }: { children: ReactNode; label: string; pressed: boolean; onHold: (v: boolean) => void }) {
  return (
    <button
      data-control
      aria-label={label}
      className={`grid h-12 w-12 place-items-center rounded-full border text-fg ${pressed ? "border-ember bg-ember text-bg" : "border-border bg-surface"}`}
      onPointerDown={(e) => { e.stopPropagation(); onHold(true); }}
      onPointerUp={(e) => { e.stopPropagation(); onHold(false); }}
      onPointerLeave={(e) => { e.stopPropagation(); onHold(false); }}
      onPointerCancel={() => onHold(false)}
    >
      <span className="h-5 w-5">{children}</span>
    </button>
  );
}

function ToggleButton({ children, label, pressed, onClick }: { children: ReactNode; label: string; pressed: boolean; onClick: () => void }) {
  return (
    <button
      data-control
      aria-label={label}
      className={`grid h-12 w-12 place-items-center rounded-full border text-fg ${pressed ? "border-ember bg-ember text-bg" : "border-border bg-surface"}`}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
    >
      <span className="h-5 w-5">{children}</span>
    </button>
  );
}

function PauseMenu() {
  return (
    <div className="absolute inset-0 grid place-items-center bg-bg/70 px-5">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-5">
        <h2 className="font-display text-2xl">Pausa</h2>
        <div className="mt-4 flex flex-col gap-2">
          <Row icon={<Play />} label="Continuar" onClick={() => useHud.setState({ phase: "play" })} />
          <Row icon={<BookOpen />} label="Notas" onClick={() => useHud.setState({ showNotes: true })} />
          <Row icon={<RotateCcw />} label="Volver al último punto" onClick={() => { commands.restartCheckpoint = true; }} />
          <Row icon={<RotateCcw />} label="Reiniciar capítulo" onClick={() => { commands.restartChapter = true; }} />
          <Row icon={<Settings />} label="Ajustes" onClick={() => useHud.setState({ showSettings: true })} />
          <Row icon={<X />} label="Menú principal" onClick={() => { commands.toMenu = true; }} />
        </div>
      </div>
    </div>
  );
}

function Row({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button className="flex h-12 items-center gap-3 rounded-xl border border-border px-3 text-left" onClick={onClick}>
      <span className="h-5 w-5 text-ember">{icon}</span>
      {label}
    </button>
  );
}

function Dead() {
  return (
    <div className="absolute inset-0 grid place-items-center bg-bg/80 px-6 text-center">
      <div className="max-w-sm">
        <p className="font-display text-xs uppercase tracking-widest text-blood">Se acabó la partida</p>
        <h2 className="mt-2 font-display text-4xl">Te quedaste</h2>
        <p className="mt-3 text-muted">La casa anota tu nombre. Puedes volver al último lugar que aún recuerda.</p>
        <div className="mt-6 flex flex-col gap-3">
          <button className="h-12 rounded-xl bg-ember font-medium text-bg" onClick={() => { commands.restartCheckpoint = true; }}>Reintentar</button>
          <button className="h-12 rounded-xl border border-border" onClick={() => { commands.toMenu = true; }}>Menú</button>
        </div>
      </div>
    </div>
  );
}

function Ending() {
  return (
    <div className="absolute inset-0 grid place-items-center bg-bg/82 px-6">
      <div className="max-w-md text-center">
        <p className="font-display text-xs uppercase tracking-widest text-ember">Capítulo I</p>
        <h2 className="mt-2 font-display text-4xl">Has sobrevivido</h2>
        <p className="mt-4 text-muted">
          Los braseros pronuncian los nombres y Elizabeth suelta la noche. Despiertas en la alfombra, el mando aún caliente. En la pantalla hay un menú que antes no estaba: Capítulo II. Alguien más acaba de pulsar start.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button className="h-12 rounded-xl bg-ember font-medium text-bg" onClick={() => { useHud.setState({ phase: "select" }); }}>Jugar de nuevo</button>
          <button className="h-12 rounded-xl border border-border" onClick={() => { commands.toMenu = true; }}>Menú</button>
        </div>
      </div>
    </div>
  );
}

function Help() {
  return (
    <Overlay title="Cómo se juega" onClose={() => useHud.setState({ showHelp: false })}>
      <ul className="space-y-2 text-sm text-muted">
        <li>Mueve con la palanca izquierda o con WASD. Arrastra el resto de la pantalla para mirar.</li>
        <li>Correr hace ruido. Elizabeth lo sigue.</li>
        <li>Agáchate dentro del armario, el seto o junto al sarcófago y apaga la linterna para ocultarte.</li>
        <li>La luz se gasta dentro de la casa. Recógela en pulsos.</li>
        <li>En la biblioteca el orden es sangre, espejo, luna.</li>
        <li>Enciende los tres braseros de la cripta para cerrar la noche.</li>
      </ul>
    </Overlay>
  );
}

function Notes() {
  const notes = useHud((s) => s.notes);
  return (
    <Overlay title="Notas" onClose={() => useHud.setState({ showNotes: false })}>
      {notes.length === 0 && <p className="text-sm text-muted">Aún no has leído nada.</p>}
      <div className="max-h-80 space-y-4 overflow-y-auto">
        {notes.map((n) => (
          <article key={n.id}>
            <h3 className="font-display text-lg">{n.title}</h3>
            <p className="mt-1 text-sm text-muted">{n.body}</p>
          </article>
        ))}
      </div>
    </Overlay>
  );
}

function SettingsPanel() {
  const sensitivity = useHud((s) => s.sensitivity);
  const volume = useHud((s) => s.volume);
  const shadows = useHud((s) => s.shadows);
  return (
    <Overlay title="Ajustes" onClose={() => { persistSettings(); useHud.setState({ showSettings: false }); }}>
      <label className="block text-sm">
        Sensibilidad de la mirada
        <input
          className="mt-2 w-full accent-ember"
          type="range"
          min={0.002}
          max={0.01}
          step={0.0002}
          value={sensitivity}
          onChange={(e) => useHud.setState({ sensitivity: Number(e.target.value) })}
        />
      </label>
      <label className="mt-4 block text-sm">
        Volumen
        <input
          className="mt-2 w-full accent-ember"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => { useHud.setState({ volume: Number(e.target.value) }); audio.ensure(); }}
        />
      </label>
      <button
        className="mt-4 h-11 w-full rounded-xl border border-border"
        onClick={() => useHud.setState({ shadows: !shadows })}
      >
        Sombras: {shadows ? "activas" : "apagadas"}
      </button>
      <p className="mt-3 text-xs text-muted">En un móvil modesto conviene dejar las sombras apagadas.</p>
    </Overlay>
  );
}

function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-bg/75 px-5">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl">{title}</h2>
          <button aria-label="Cerrar" className="grid h-11 w-11 place-items-center" onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
