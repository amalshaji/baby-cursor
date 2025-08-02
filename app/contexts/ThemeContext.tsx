"use client";

import { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("dark"); // Default to dark to prevent flash
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    
    // Check if user has a saved preference
    const savedTheme = localStorage.getItem("baby-cursor-theme") as Theme;
    
    if (savedTheme && (savedTheme === "light" || savedTheme === "dark")) {
      // User has explicitly chosen a theme before
      setTheme(savedTheme);
    } else {
      // No saved preference, use browser's preferred theme
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const browserTheme = prefersDark ? "dark" : "light";
      setTheme(browserTheme);
      // Don't save to localStorage yet - only save when user explicitly chooses
    }

    // Listen for changes to the browser's color scheme preference
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (e: MediaQueryListEvent) => {
      // Only auto-update if user hasn't set an explicit preference
      const currentSavedTheme = localStorage.getItem("baby-cursor-theme");
      if (!currentSavedTheme) {
        setTheme(e.matches ? "dark" : "light");
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    if (mounted) {
      document.documentElement.setAttribute("data-theme", theme);
      // Also add/remove the 'dark' class for broader compatibility
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      console.log('Theme changed to:', theme); // Debug log
    }
  }, [theme, mounted]);

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    // Save to localStorage when user explicitly chooses
    localStorage.setItem("baby-cursor-theme", newTheme);
  };

  const setThemeExplicit = (newTheme: Theme) => {
    setTheme(newTheme);
    // Save to localStorage when explicitly setting theme
    if (mounted) {
      localStorage.setItem("baby-cursor-theme", newTheme);
    }
  };

  if (!mounted) {
    return null;
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme: setThemeExplicit }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}