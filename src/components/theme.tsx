"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Menu } from "./overlays";

type Theme = "light" | "dark" | "system";
const KEY = "eventpilot:theme";

/** Runs before paint (inlined in <head>) so there is no light/dark flash. */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('${KEY}')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

function apply(t: Theme) {
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const onMq = () => {
    if (get() === "system") apply("system");
    cb();
  };
  mq.addEventListener("change", onMq);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", onMq);
  };
}
const get = (): Theme => (localStorage.getItem(KEY) as Theme) || "system";

export function setTheme(t: Theme) {
  localStorage.setItem(KEY, t);
  apply(t);
  listeners.forEach((l) => l());
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, get, () => "system" as Theme);
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <Menu
      label="Theme"
      trigger={(p) => (
        <button {...p} aria-label="Change theme" className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
          <Icon className="h-4 w-4" />
        </button>
      )}
      items={[
        { label: "Light", icon: <Sun className="h-4 w-4" />, onSelect: () => setTheme("light"), hint: theme === "light" ? "✓" : undefined },
        { label: "Dark", icon: <Moon className="h-4 w-4" />, onSelect: () => setTheme("dark"), hint: theme === "dark" ? "✓" : undefined },
        { label: "System", icon: <Monitor className="h-4 w-4" />, onSelect: () => setTheme("system"), hint: theme === "system" ? "✓" : undefined },
      ]}
    />
  );
}
