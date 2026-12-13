import { useEffect, useState } from 'react'

interface ReleaseInfo {
  version: string
  url: string
}

// Optional release check. Homelable-m publishes builds from `homelable-m/main`
// rather than tagged releases, so this stays off unless a build explicitly sets
// VITE_CHECK_RELEASES=true. Standalone builds never call out to GitHub.
const CHECK_RELEASES = import.meta.env.VITE_CHECK_RELEASES === 'true'
const STANDALONE = import.meta.env.VITE_STANDALONE === 'true'
const RELEASES_ENDPOINT = 'https://api.github.com/repos/KonnoAmon/Homelable-m/releases/latest'

let cache: ReleaseInfo | null | 'error' | 'pending' = null

export function useLatestRelease(currentVersion: string) {
  const enabled = CHECK_RELEASES && !STANDALONE
  const [latest, setLatest] = useState<ReleaseInfo | null>(
    enabled && cache && cache !== 'error' && cache !== 'pending' ? cache : null,
  )

  useEffect(() => {
    if (!enabled) return
    if (cache !== null) return
    cache = 'pending'
    fetch(RELEASES_ENDPOINT, {
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => {
        if (!res.ok) { cache = 'error'; return }
        return res.json()
      })
      .then((data) => {
        // A fork without releases (or an unexpected payload) stays silent.
        if (!data || typeof data.tag_name !== 'string' || !data.tag_name || !data.html_url) {
          cache = 'error'
          return
        }
        const version = data.tag_name.replace(/^v/, '')
        const info: ReleaseInfo = { version, url: data.html_url }
        cache = info
        setLatest(info)
      })
      .catch(() => {
        cache = 'error'
      })
  }, [enabled])

  const hasUpdate = enabled && latest !== null && latest.version !== currentVersion
  return { latest, hasUpdate }
}
