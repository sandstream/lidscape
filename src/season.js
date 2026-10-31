// Which season it is. The page's default season follows the date, so the picture
// changes with the calendar. The months are the meteorological seasons: winter is
// December to February in the north and June to August in the south. Between the
// tropics there are no four seasons, so the picture stays as it is.

export const SEASON_IDS = ['spring', 'summer', 'autumn', 'winter']
const TROPIC = 23.5

export function seasonFor(date, lat) {
  if (Math.abs(lat) < TROPIC) return null
  // Months run 0 to 11; a south city is half a year ahead.
  const month = (date.getMonth() + (lat < 0 ? 6 : 0)) % 12
  if (month === 11 || month < 2) return 'winter'
  if (month < 5) return 'spring'
  if (month < 8) return 'summer'
  return 'autumn'
}

// The ?season= value: a season, 'none', or anything else for the date.
export function resolveSeason(choice, date, lat) {
  if (choice === 'none') return null
  if (SEASON_IDS.includes(choice)) return choice
  return seasonFor(date, lat)
}
