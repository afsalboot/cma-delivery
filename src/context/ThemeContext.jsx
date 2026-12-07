"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";

export const THEME_STORAGE_KEY = "theme";
export const THEME_OPTIONS = ["light", "dark", "system"];

const THEME_COLORS = {
  light: "#ffffff",
  dark: "#15181d",
};

const CHANGE_EVENT = "app-theme-change";
const DARK_QUERY = "(prefers-color-scheme: dark)";

// Runs inline in <head> before first paint so there is no flash of the wrong
// theme. Keep in sync with the logic below.
export const themeInitScript = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");if(p!=="light"&&p!=="dark")p="system";var d=p==="dark"||(p==="system"&&window.matchMedia("${DARK_QUERY}").matches);var r=document.documentElement;r.dataset.theme=d?"dark":"light";r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

// External stores: the saved preference and the phone's dark-mode setting.

const subscribePreference = (callback) => {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);

  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
};

const getPreference = () => {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);

  return THEME_OPTIONS.includes(stored) ? stored : "system";
};

const subscribeSystem = (callback) => {
  const media = window.matchMedia(DARK_QUERY);

  media.addEventListener("change", callback);

  return () => media.removeEventListener("change", callback);
};

const getSystemDark = () => window.matchMedia(DARK_QUERY).matches;

const applyTheme = (resolved) => {
  const root = document.documentElement;

  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;

  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute("content", THEME_COLORS[resolved]));
};

const ThemeContext = createContext({
  preference: "system",
  resolved: "light",
  setPreference: () => {},
});

export function ThemeProvider({ children }) {
  const preference = useSyncExternalStore(
    subscribePreference,
    getPreference,
    () => "system",
  );
  const systemDark = useSyncExternalStore(subscribeSystem, getSystemDark, () => false);
  const resolved =
    preference === "system" ? (systemDark ? "dark" : "light") : preference;

  // Reads the stores directly instead of `resolved`: during hydration the render
  // still holds the server defaults, and applying those would flash light mode.
  useEffect(() => {
    const current = getPreference();

    applyTheme(current === "system" ? (getSystemDark() ? "dark" : "light") : current);
  }, [resolved]);

  const setPreference = useCallback((next) => {
    const value = THEME_OPTIONS.includes(next) ? next : "system";

    window.localStorage.setItem(THEME_STORAGE_KEY, value);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return (
    <ThemeContext.Provider value={{ preference, resolved, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
