import { ReactNode, useEffect } from "react";

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = (isDark: boolean) =>
      document.documentElement.classList.toggle("dark", isDark);
    const onChange = (e: MediaQueryListEvent) => apply(e.matches);

    apply(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return children;
};
