import { createContext, useContext } from 'react'

export const LanguageContext = createContext(null)

export function useLanguage() {
  const value = useContext(LanguageContext)
  if (!value) throw new Error('useLanguage debe usarse dentro de LanguageProvider')
  return value
}
