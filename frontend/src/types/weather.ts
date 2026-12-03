import type { AppIconName } from '../components/AppIcon'

// Open-Meteo WMO weather codes → local UI icon (Lucide) + label. The greeting
// card on the dashboard renders these via <AppIcon name={weather.currentIcon} />.
// Keep entries as `AppIconName` so a typo fails the type check.
export const WMO_CODES: Record<number, { description: string; icon: AppIconName }> = {
  0:  { description: 'Clear sky',              icon: 'sun' },
  1:  { description: 'Mainly clear',           icon: 'cloud-sun' },
  2:  { description: 'Partly cloudy',          icon: 'cloud-sun' },
  3:  { description: 'Overcast',               icon: 'cloud' },
  45: { description: 'Foggy',                  icon: 'cloud-fog' },
  48: { description: 'Rime fog',               icon: 'cloud-fog' },
  51: { description: 'Light drizzle',          icon: 'cloud-drizzle' },
  53: { description: 'Drizzle',                icon: 'cloud-drizzle' },
  55: { description: 'Dense drizzle',          icon: 'cloud-drizzle' },
  56: { description: 'Freezing drizzle',       icon: 'cloud-drizzle' },
  57: { description: 'Freezing drizzle',       icon: 'cloud-drizzle' },
  61: { description: 'Light rain',             icon: 'cloud-rain' },
  63: { description: 'Rain',                   icon: 'cloud-rain' },
  65: { description: 'Heavy rain',             icon: 'cloud-rain' },
  66: { description: 'Freezing rain',          icon: 'cloud-rain' },
  67: { description: 'Freezing rain',          icon: 'cloud-rain' },
  71: { description: 'Light snow',             icon: 'cloud-snow' },
  73: { description: 'Snow',                   icon: 'cloud-snow' },
  75: { description: 'Heavy snow',             icon: 'cloud-snow' },
  77: { description: 'Snow grains',            icon: 'cloud-snow' },
  80: { description: 'Light showers',          icon: 'cloud-rain' },
  81: { description: 'Showers',                icon: 'cloud-rain' },
  82: { description: 'Heavy showers',          icon: 'cloud-rain' },
  85: { description: 'Snow showers',           icon: 'cloud-snow' },
  86: { description: 'Snow showers',           icon: 'cloud-snow' },
  95: { description: 'Thunderstorm',           icon: 'cloud-lightning' },
  96: { description: 'Thunderstorm with hail', icon: 'cloud-lightning' },
  99: { description: 'Thunderstorm with hail', icon: 'cloud-lightning' },
}

export interface OpenMeteoResponse {
  current: {
    temperature_2m: number
    weathercode: number
  }
  daily: {
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    weathercode: number[]
  }
}

export interface WeatherData {
  city: string
  currentTemp: number
  currentIcon: AppIconName
  currentDesc: string
  todayHigh: number
  todayLow: number
  tomorrowHigh: number
  tomorrowLow: number
  tomorrowIcon: AppIconName
  tomorrowDesc: string
}
