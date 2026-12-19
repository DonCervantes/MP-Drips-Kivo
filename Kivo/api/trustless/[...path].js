/* global process */
import { getPathSegments, proxyRequest } from '../../server/proxy.js'

const TRUSTLESS_URLS = {
  testnet: 'https://dev.api.trustlesswork.com',
  mainnet: 'https://api.trustlesswork.com',
}

export default async function handler(req, res) {
  const pathSegments = getPathSegments(req)
  const environment = pathSegments.shift()

  if (!TRUSTLESS_URLS[environment]) {
    return res.status(400).json({ error: 'Invalid Trustless Work environment.' })
  }

  const apiKey = environment === 'mainnet'
    ? process.env.TRUSTLESS_API_KEY_MAINNET
    : process.env.TRUSTLESS_API_KEY

  return proxyRequest(req, res, {
    upstreamBaseUrl: TRUSTLESS_URLS[environment],
    apiKey,
    apiKeyHeader: 'x-api-key',
    pathSegments,
  })
}
