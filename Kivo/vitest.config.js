import { defineConfig } from 'vitest/config'

/**
 * Unit tests for the pure modules used by the escrow flows
 * (inspection window, offer links, multi-release payloads).
 * Node environment is enough: no DOM rendering is required.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.js', 'api/**/*.test.js'],
  },
})
