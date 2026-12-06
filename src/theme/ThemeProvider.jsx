import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { palettes } from './tokens';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const systemTheme = useColorScheme();
  const [override, setOverride] = useState(null);
  const theme = override || (systemTheme === 'dark' ? 'dark' : 'light');
  const toggleTheme = useCallback(() => setOverride((current) => {
    const active = current || (systemTheme === 'dark' ? 'dark' : 'light');
    return active === 'dark' ? 'light' : 'dark';
  }), [systemTheme]);
  const value = useMemo(() => ({ theme, isDark: theme === 'dark', colors: palettes[theme], toggleTheme }), [theme, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
