import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildUpstreamUrl, proxyRequest } from './proxy'

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    status(code) {
      this.statusCode = code
      return this
    },
    setHeader(name, value) {
      this.headers[name] = value
    },
    send(body) {
      this.body = body
      return this
    },
    end() {
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

describe('BFF proxy', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('builds an upstream URL without forwarding the catch-all path', () => {
    const url = buildUpstreamUrl(
      'https://api.example.com',
      ['ramp', 'wallet'],
      { path: ['ramp', 'wallet'], limit: ['10', '20'] },
    )

    expect(url.href).toBe(
      'https://api.example.com/ramp/wallet?limit=10&limit=20',
    )
  })

  it('injects the server API key and forwards the request body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const response = createResponse()

    await proxyRequest({
      method: 'POST',
      query: { path: ['ramp', 'wallet'] },
      body: { blockchain: 'stellar' },
    }, response, {
      upstreamBaseUrl: 'https://api.example.com',
      apiKey: 'server-secret',
      apiKeyHeader: 'Authorization',
      pathSegments: ['ramp', 'wallet'],
    })

    expect(response.statusCode).toBe(201)
    expect(response.body).toBe(JSON.stringify({ ok: true }))
    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, options] = fetchMock.mock.calls[0]
    expect(url.href).toBe('https://api.example.com/ramp/wallet')
    expect(options.headers.Authorization).toBe('server-secret')
    expect(options.body).toBe(JSON.stringify({ blockchain: 'stellar' }))
  })

  it('rejects requests when the server API key is absent', async () => {
    const response = createResponse()

    await proxyRequest({
      method: 'GET',
      query: {},
    }, response, {
      upstreamBaseUrl: 'https://api.example.com',
      apiKey: '',
      apiKeyHeader: 'x-api-key',
      pathSegments: ['helper', 'status'],
    })

    expect(response.statusCode).toBe(500)
    expect(response.body).toEqual({
      error: 'Server API key is not configured.',
    })
  })
})
