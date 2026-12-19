/* global process */
import { getPathSegments, proxyRequest } from '../../server/proxy.js'

export default async function handler(req, res) {
  const apiKey = process.env.ETHERFUSE_API_KEY
  const upstreamBaseUrl =
    process.env.ETHERFUSE_BASE_URL || 'https://api.sand.etherfuse.com'

  return proxyRequest(req, res, {
    upstreamBaseUrl,
    apiKey,
    apiKeyHeader: 'Authorization',
    pathSegments: getPathSegments(req),
  })
}
