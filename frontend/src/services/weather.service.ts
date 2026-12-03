import { WMO_CODES, type OpenMeteoResponse, type WeatherData } from '../types/weather'

const WEATHER_BASE = 'https://api.open-meteo.com/v1/forecast'
const GEO_BASE = 'https://api.bigdatacloud.net/data/reverse-geocode-client'

function decode(code: number) {
  return WMO_CODES[code] ?? { description: 'Unknown', icon: 'thermometer' as const }
}

async function reverseGeocode(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(`${GEO_BASE}?latitude=${lat}&longitude=${lon}&localityLanguage=en`)
    if (!res.ok) return ''
    const data = await res.json()
    return data.city || data.locality || ''
  } catch {
    return ''
  }
}

export async function fetchWeather(lat: number, lon: number): Promise<WeatherData> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'temperature_2m,weathercode',
    daily: 'temperature_2m_max,temperature_2m_min,weathercode',
    timezone: 'auto',
    forecast_days: '2',
  })

  const [weatherRes, city] = await Promise.all([
    fetch(`${WEATHER_BASE}?${params}`),
    reverseGeocode(lat, lon),
  ])

  if (!weatherRes.ok) throw new Error(`Weather API ${weatherRes.status}`)

  const raw: OpenMeteoResponse = await weatherRes.json()
  const current = decode(raw.current.weathercode)
  const tomorrow = decode(raw.daily.weathercode[1])

  return {
    city,
    currentTemp: Math.round(raw.current.temperature_2m),
    currentIcon: current.icon,
    currentDesc: current.description,
    todayHigh: Math.round(raw.daily.temperature_2m_max[0]),
    todayLow: Math.round(raw.daily.temperature_2m_min[0]),
    tomorrowHigh: Math.round(raw.daily.temperature_2m_max[1]),
    tomorrowLow: Math.round(raw.daily.temperature_2m_min[1]),
    tomorrowIcon: tomorrow.icon,
    tomorrowDesc: tomorrow.description,
  }
}
