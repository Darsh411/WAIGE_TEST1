import { useEffect, useState } from 'react'
import { fetchWeather } from '../services/weather.service'
import type { WeatherData } from '../types/weather'

const CACHE_KEY = 'payazzure_weather_cache'
const COORDS_KEY = 'payazzure_user_coords'
const TTL = 30 * 60 * 1000

// Previously we fell back to Hyderabad coordinates when geolocation was
// unavailable or denied — but that showed a stranger's weather to every
// user in a different city. Now, no coords = no weather panel.

interface CachedWeather {
  data: WeatherData
  ts: number
  lat: number
  lon: number
}

// The old build's fallback pinned everyone to Hyderabad — 17.385°N, 78.487°E —
// when geolocation wasn't available. Any cache entry rounding to those coords
// is discarded so returning users don't keep seeing that city's weather.
const isFallbackCoord = (lat: number, lon: number): boolean =>
  Math.abs(lat - 17.385) < 0.01 && Math.abs(lon - 78.4867) < 0.01

function getCached(): WeatherData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const cached: CachedWeather = JSON.parse(raw)
    if (isFallbackCoord(cached.lat, cached.lon)) {
      localStorage.removeItem(CACHE_KEY)
      localStorage.removeItem(COORDS_KEY)
      return null
    }
    if (Date.now() - cached.ts < TTL) return cached.data
  } catch { /* ignore */ }
  return null
}

function setCache(data: WeatherData, lat: number, lon: number) {
  const entry: CachedWeather = { data, ts: Date.now(), lat, lon }
  localStorage.setItem(CACHE_KEY, JSON.stringify(entry))
}

function getSavedCoords(): { lat: number; lon: number } | null {
  try {
    const raw = localStorage.getItem(COORDS_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch { /* ignore */ }
  return null
}

function getCoords(): Promise<{ lat: number; lon: number } | null> {
  const saved = getSavedCoords()
  if (saved) return Promise.resolve(saved)

  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude }
        localStorage.setItem(COORDS_KEY, JSON.stringify(coords))
        resolve(coords)
      },
      () => resolve(null),
      { timeout: 8000 }
    )
  })
}

export function useWeather() {
  const [weather, setWeather] = useState<WeatherData | null>(getCached)
  const [loading, setLoading] = useState(!getCached())

  useEffect(() => {
    if (weather) {
      setLoading(false)
    }

    let cancelled = false
    ;(async () => {
      try {
        const coords = await getCoords()
        // No location permission = no weather. Leaves the greeting card as
        // just the salutation + date, rather than showing weather for a city
        // the user isn't in.
        if (!coords) return
        const { lat, lon } = coords
        const data = await fetchWeather(lat, lon)
        if (!cancelled) {
          setWeather(data)
          setCache(data, lat, lon)
        }
      } catch {
        /* keep cached or null */
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => { cancelled = true }
  }, [])

  return { weather, loading }
}
