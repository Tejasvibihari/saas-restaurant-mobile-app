import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { palettes } from './tokens';

const ThemeContext = createContext(null);

function colorToRgba(color, alpha) {
  if (typeof color !== 'string') return null;
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    const clean = trimmed.slice(1);
    const full = clean.length === 3 || clean.length === 4
      ? clean.slice(0, 3).split('').map((c) => c + c).join('')
      : clean.length >= 6
        ? clean.slice(0, 6)
        : '';
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  const rgbMatch = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]},${rgbMatch[2]},${rgbMatch[3]},${alpha})`;
  }
  return null;
}

function isValidColor(color) {
  if (typeof color !== 'string') return false;
  const trimmed = color.trim();
  return (
    /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed) ||
    /^rgba?\([^)]+\)$/i.test(trimmed) ||
    /^hsla?\([^)]+\)$/i.test(trimmed)
  );
}

export function ThemeProvider({ children }) {
  const systemTheme = useColorScheme();
  const [override, setOverride] = useState(null);
  const [primaryColor, setPrimaryColor] = useState('');
  const [appearance, setAppearance] = useState(null);

  const theme = override || (systemTheme === 'dark' ? 'dark' : 'light');

  const setTheme = useCallback((next) => {
    if (next === 'dark' || next === 'light') {
      setOverride(next);
    } else if (next === 'system') {
      setOverride(null);
    }
  }, []);

  const toggleTheme = useCallback(() => setOverride((current) => {
    const active = current || (systemTheme === 'dark' ? 'dark' : 'light');
    return active === 'dark' ? 'light' : 'dark';
  }), [systemTheme]);

  const applyAppearance = useCallback((nextAppearance) => {
    if (!nextAppearance) return;
    setAppearance(nextAppearance);
    if (isValidColor(nextAppearance.primaryColor)) {
      setPrimaryColor(nextAppearance.primaryColor.trim());
    }
    if (nextAppearance.theme && nextAppearance.theme !== 'system') {
      setTheme(nextAppearance.theme);
    }
  }, [setTheme]);

  const colors = useMemo(() => {
    const base = palettes[theme];
    if (!primaryColor) return base;
    const soft = colorToRgba(primaryColor, theme === 'dark' ? 0.16 : 0.11) || base.accentSoft;
    return {
      ...base,
      accent: primaryColor,
      accentSoft: soft,
    };
  }, [theme, primaryColor]);

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      colors,
      primaryColor: colors.accent,
      appearance,
      setTheme,
      toggleTheme,
      setPrimaryColor,
      applyAppearance,
    }),
    [theme, colors, appearance, setTheme, toggleTheme, applyAppearance],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
