import { useState } from 'react'
import { translations } from '../i18n/translations'
import { LanguageContext } from './language-context'

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState('es')

  const t = translations[lang]

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}
