import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

function read(path) {
  return readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
}

describe('repo hardening', () => {
  it('incluye LICENSE, .env.example y Dependabot', () => {
    expect(read('../../../LICENSE')).toContain('MIT License')
    expect(read('../../.env.example')).toContain('VITE_ACCESLY_APP_ID_MAINNET')
    expect(read('../../../.github/dependabot.yml')).toContain('package-ecosystem: npm')
  })

  it('ya no instala Supabase', () => {
    expect(JSON.stringify(JSON.parse(read('../../package.json')))).not.toContain('supabase')
  })

  it('divide Ramp y BuyPage con React.lazy', () => {
    expect(read('../Root.jsx')).toContain("lazy(() => import('./pages/BuyPage'")
    expect(read('../App.jsx')).toContain("lazy(() => import('./components/Ramp/RampPage'")
  })

  it('ejecuta lint, tests, build y audit en CI', () => {
    const ci = read('../../../.github/workflows/ci.yml')

    for (const command of ['npm run lint', 'npm test', 'npm run build', 'npm audit --omit=dev']) {
      expect(ci).toContain(command)
    }
  })
})
