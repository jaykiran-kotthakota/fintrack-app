import AsyncStorage from '@react-native-async-storage/async-storage';
import { CATEGORY_LIST } from '../theme/categoryIcons';

const CUSTOM_CATEGORIES_KEY = 'custom_categories';
const HIDDEN_CATEGORIES_KEY = 'hidden_categories';

// Listeners that get notified whenever categories change
const listeners = new Set();

export function subscribeCategoryChanges(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function notifyListeners(categories) {
  listeners.forEach((cb) => cb(categories));
}

async function readList(key) {
  try {
    const jsonValue = await AsyncStorage.getItem(key);
    return jsonValue != null ? JSON.parse(jsonValue) : [];
  } catch (e) {
    console.error(`Failed to load ${key}`, e);
    return [];
  }
}

export function getCustomCategories() {
  return readList(CUSTOM_CATEGORIES_KEY);
}

// Built-in categories (minus any the user removed) followed by custom ones
export async function getAllCategories() {
  const [custom, hidden] = await Promise.all([readList(CUSTOM_CATEGORIES_KEY), readList(HIDDEN_CATEGORIES_KEY)]);
  return [...CATEGORY_LIST.filter((c) => !hidden.includes(c)), ...custom];
}

export async function addCustomCategory(newCategory) {
  try {
    const cleaned = newCategory.trim();
    const hidden = await readList(HIDDEN_CATEGORIES_KEY);
    // Re-adding a removed built-in just un-hides it
    if (CATEGORY_LIST.includes(cleaned)) {
      if (!hidden.includes(cleaned)) return false;
      await AsyncStorage.setItem(HIDDEN_CATEGORIES_KEY, JSON.stringify(hidden.filter((c) => c !== cleaned)));
      const updated = await getAllCategories();
      notifyListeners(updated);
      return true;
    }
    const existing = await getCustomCategories();
    if (!cleaned || existing.includes(cleaned)) {
      return false;
    }
    await AsyncStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify([...existing, cleaned]));
    const updated = await getAllCategories();
    notifyListeners(updated);
    return true;
  } catch (e) {
    console.error('Failed to save custom category', e);
    return false;
  }
}

// Existing transactions keep their category; it just stops being offered for new ones.
export async function removeCategory(name) {
  if (CATEGORY_LIST.includes(name)) {
    const hidden = await readList(HIDDEN_CATEGORIES_KEY);
    if (!hidden.includes(name)) {
      await AsyncStorage.setItem(HIDDEN_CATEGORIES_KEY, JSON.stringify([...hidden, name]));
    }
  } else {
    const custom = await getCustomCategories();
    await AsyncStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(custom.filter((c) => c !== name)));
  }
  const updated = await getAllCategories();
  notifyListeners(updated);
}
