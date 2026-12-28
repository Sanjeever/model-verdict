import { useEffect, useState } from "react";

export type Locale = "en" | "zh-CN";
export type Preference = "system" | "light" | "dark";
export type Language = "system" | Locale;

export const isDesktop = location.hostname === "wails.localhost" || location.protocol === "wails:";

export function usePreferences() {
  const [theme, setTheme] = useState<Preference>(() => {
    const saved = localStorage.getItem("theme");
    return saved === "light" || saved === "dark" ? saved : "system";
  });
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem("language");
    return saved === "en" || saved === "zh-CN" ? saved : "system";
  });
  const locale = language === "system"
    ? navigator.language.toLowerCase().startsWith("zh") ? "zh-CN" : "en"
    : language;

  useEffect(() => {
    localStorage.setItem("theme", theme);
    const query = matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      document.documentElement.dataset.theme = theme === "system" ? (query.matches ? "dark" : "light") : theme;
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("language", language);
    document.documentElement.lang = locale;
  }, [language, locale]);

  return { theme, setTheme, language, setLanguage, locale };
}
