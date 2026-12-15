/** Reproducible, offline-only render requests for the public 0.2.0 gallery. */
const services = (...layers) => ({ layers })
export const examples = {
  prague: { destination: 'prague', dpi: 300 },
  'prague-services': {
    destination: 'prague',
    radius: 850,
    count: 5,
    theme: 'minimal',
    layers: ['labels', 'sights'],
    services: services('toilets', 'drinking_water', 'bench'),
  },
  'rome-guide': {
    destination: 'rome',
    format: 'guide',
    count: 18,
    selection: { level: 3, profiles: ['romantic', 'history', 'photo'] },
    services: services('toilets', 'bench', 'drinking_water', 'restaurant'),
    trip: {
      days: 3,
      dayMinutes: 480,
      maxKm: 10,
      speed: 4,
      breakMinutes: 45,
      startTime: '09:00',
      reserveMinutes: 20,
      visitMinutes: { monument: 35 },
    },
  },
  'vienna-senior': {
    destination: 'vienna',
    count: 7,
    selection: { profiles: ['senior'] },
    theme: 'contrast',
    services: services('rest', 'toilets', 'pharmacy'),
  },
  'barcelona-family': {
    destination: 'barcelona',
    selection: { profiles: ['family'] },
    services: services('playground', 'toilets', 'drinking_water'),
  },
  'santa-maria': {
    destination: 'santa-maria',
    template: 'holiday',
    selection: { profiles: ['seaside'] },
    services: services('toilets', 'drinking_water', 'pharmacy'),
  },
  sal: { destination: 'sal', template: 'nature', count: 8, selection: { profiles: ['seaside', 'photo'] } },
  krkonose: {
    destination: 'krkonose',
    template: 'hiking',
    selection: { profiles: ['hiking'] },
    services: services('shelter', 'drinking_water'),
  },
}
