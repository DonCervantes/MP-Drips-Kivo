export function getPathSegments(req) {
  const path = req.query?.path
  if (Array.isArray(path)) return path
  return path ? [path] : []
}

export function buildUpstreamUrl(baseUrl, pathSegments, query = {}) {
  const url = new URL(`${baseUrl.replace(/\/$/, '')}/${pathSegments.join('/')}`)

  for (const [key, value] of Object.entries(query)) {
    if (key === 'path' || value == null) continue
    const values = Array.isArray(value) ? value : [value]
    for (const item of values) url.searchParams.append(key, item)
  }

  return url
}

export async function proxyRequest(req, res, {
  upstreamBaseUrl,
  apiKey,
  apiKeyHeader,
  pathSegments,
}) {
  if (!apiKey) {
    return res.status(500).json({ error: 'Server API key is not configured.' })
  }

  const method = req.method?.toUpperCase()
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(method)) {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const url = buildUpstreamUrl(upstreamBaseUrl, pathSegments, req.query)
  const headers = {
    Accept: 'application/json',
    [apiKeyHeader]: apiKey,
  }

  const hasBody = !['GET', 'HEAD'].includes(method)
  if (hasBody) headers['Content-Type'] = 'application/json'

  try {
    const upstream = await fetch(url, {
      method,
      headers,
      body: hasBody && req.body != null
        ? (typeof req.body === 'string' ? req.body : JSON.stringify(req.body))
        : undefined,
    })

    const text = await upstream.text()
    const contentType = upstream.headers.get('content-type')
    if (contentType) res.setHeader('Content-Type', contentType)

    if (!text) return res.status(upstream.status).end()
    return res.status(upstream.status).send(text)
  } catch (error) {
    console.error('BFF upstream request failed:', error)
    return res.status(502).json({ error: 'Upstream request failed.' })
  }
}
