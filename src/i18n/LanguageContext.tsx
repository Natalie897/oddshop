import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Language = 'ru' | 'en'

type LanguageContextValue = {
  language: Language
  setLanguage: (value: Language) => void
  t: (english: string, russian: string) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

function storedLanguage(): Language {
  try {
    return window.localStorage.getItem('odd-language') === 'en' ? 'en' : 'ru'
  } catch {
    return 'ru'
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(storedLanguage)

  useEffect(() => {
    document.documentElement.lang = language
    try { window.localStorage.setItem('odd-language', language) } catch { /* storage unavailable */ }
  }, [language])

  const value: LanguageContextValue = {
    language,
    setLanguage,
    t: (english, russian) => language === 'ru' ? russian : english,
  }

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider')
  return context
}

const russianProductNames: Record<string, string> = {
  'odd-cap-checkered': 'КЕПКА ODD — КЛЕТКА',
  'odd-cap-black': 'КЕПКА ODD — ЧЁРНАЯ',
  'odd-cap-dark-blue': 'КЕПКА ODD — ТЁМНО-СИНЯЯ',
  'odd-cap-jeans': 'КЕПКА ODD — ДЖИНСОВАЯ',
  'odd-cap-beige': 'КЕПКА ODD — БЕЖЕВАЯ',
  'odd-tote-dark-blue': 'СУМКА BLU — КОЛЛЕКЦИЯ 2026',
  'odd-cap-gray': 'КЕПКА ODD — СЕРАЯ',
  'odd-tee-black': 'ФУТБОЛКА — КОЛЛЕКЦИЯ 2026',
  'odd-cap-brown': 'КЕПКА ODD — КОРИЧНЕВАЯ',
}

export function productName(product: { id: string; name: string }, language: Language) {
  return language === 'ru' ? (russianProductNames[product.id] ?? product.name) : product.name
}

