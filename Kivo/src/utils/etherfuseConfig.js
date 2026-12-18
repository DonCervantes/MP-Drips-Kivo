export const ETHERFUSE_SANDBOX_URL = 'https://api.sand.etherfuse.com'

export function resolveEtherfuseBaseUrl(environment, configuredUrl) {
  if (environment === 'sandbox') {
    return configuredUrl || ETHERFUSE_SANDBOX_URL
  }

  if (environment === 'production') {
    if (!configuredUrl) {
      throw new Error(
        'VITE_ETHERFUSE_BASE_URL is required when VITE_ETHERFUSE_ENV=production.',
      )
    }
    return configuredUrl
  }

  throw new Error(
    'VITE_ETHERFUSE_ENV must be explicitly set to sandbox or production.',
  )
}

export function isLocalHostname(hostname) {
  return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname)
}

export function isEtherfuseSandbox(environment, hostname) {
  return environment === 'sandbox' && isLocalHostname(hostname)
}
