import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lightColors, darkColors } from './colors';
import { setDisplayCurrency } from '../utils/format';

const THEME_KEY = 'theme_mode';
const CURRENCY_KEY = 'currency';
const ThemeContext = createContext();

export const useTheme = () => useContext(ThemeContext);

// Holds app-wide display preferences (theme + currency) so every screen re-renders on change.
export const ThemeProvider = ({ children }) => {
  // The redesign is light-first; dark is an opt-in from Profile.
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [currency, setCurrencyState] = useState('INR');

  useEffect(() => {
    AsyncStorage.multiGet([THEME_KEY, CURRENCY_KEY]).then(([[, theme], [, cur]]) => {
      if (theme === 'dark') setIsDarkMode(true);
      if (cur) {
        setDisplayCurrency(cur);
        setCurrencyState(cur);
      }
    }).catch(() => {});
  }, []);

  const toggleTheme = () => {
    setIsDarkMode((prev) => {
      AsyncStorage.setItem(THEME_KEY, prev ? 'light' : 'dark').catch(() => {});
      return !prev;
    });
  };

  const setCurrency = (code) => {
    setDisplayCurrency(code);
    setCurrencyState(code);
    AsyncStorage.setItem(CURRENCY_KEY, code).catch(() => {});
  };

  const colors = isDarkMode ? darkColors : lightColors;

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleTheme, colors, currency, setCurrency }}>
      {children}
    </ThemeContext.Provider>
  );
};
