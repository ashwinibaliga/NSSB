import { get, ref, update } from 'firebase/database'

const GEOAPIFY_KEY = import.meta.env.VITE_GEOAPIFY_API_KEY
const inFlight = new Map()

export async function getAddress(lat, lon) {
  const details = await getLocationDetails(lat, lon)
  return details?.address ?? null
}

export async function getLocationDetails(lat, lon) {
  const latitude = Number(lat), longitude = Number(lon)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (!GEOAPIFY_KEY) throw new Error('Geoapify is not configured. Set VITE_GEOAPIFY_API_KEY.')

  const query = new URLSearchParams({ lat: String(latitude), lon: String(longitude), format: 'json', apiKey: GEOAPIFY_KEY })
  const response = await fetch(`https://api.geoapify.com/v1/geocode/reverse?${query}`)
  if (!response.ok) throw new Error(`Geoapify error ${response.status}`)
  const data = await response.json()
  const result = data.results?.[0]
  if (!result) return null
  return {
    address: result.formatted ?? null,
    city: result.city ?? result.town ?? result.village ?? result.municipality ?? null,
    region: result.state_district ?? result.county ?? result.region ?? null,
    state: result.state ?? null,
    componentsResolved: true,
  }
}

export function getOrFetchAddress(db, id, item = {}) {
  if (item.address) return Promise.resolve(item.address)
  return getOrFetchLocationDetails(db, id, item).then(details => details?.address ?? null)
}

export function getOrFetchLocationDetails(db, id, item = {}) {
  const latitude = Number(item.latitude), longitude = Number(item.longitude)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return Promise.resolve(null)

  const requestKey = `${id}:${latitude}:${longitude}`
  if (inFlight.has(requestKey)) return inFlight.get(requestKey)

  const request = (async () => {
    const locationRef = ref(db, `locations/${id}`)
    try {
      const cached = (await get(locationRef)).val()
      const sameCoordinates = Number(cached?.latitude) === latitude && Number(cached?.longitude) === longitude
      if (sameCoordinates && cached?.componentsResolved === true) return cached
    } catch (error) {
      // Continue with geocoding; the address can still be displayed if cache reads are denied.
      console.warn('Could not read the cached location address from Firebase:', error)
    }

    const details = await getLocationDetails(latitude, longitude)
    if (!details) return null
    try {
      await update(locationRef, { ...details, latitude, longitude })
    } catch (error) {
      // Keep the fetched address usable in this view even if Firebase rules prevent caching it.
      console.warn('Could not cache the Geoapify address in Firebase:', error)
    }
    return { ...details, latitude, longitude }
  })().finally(() => inFlight.delete(requestKey))

  inFlight.set(requestKey, request)
  return request
}
