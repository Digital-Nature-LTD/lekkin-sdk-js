// Compile-time checks, run by `npm run typecheck`. Each @ts-expect-error must
// be an error, or tsc fails: the generated methods must stay strictly typed.
import { Lekkin } from '../src/index.js'

declare const lekkin: Lekkin

// @ts-expect-error clubId is required
void lekkin.getClub({})
// @ts-expect-error bookFacility needs a body
void lekkin.bookFacility({ clubId: 'c', facilityId: 'p' })
// @ts-expect-error the body is checked against the spec
void lekkin.bookFacility({ clubId: 'c', facilityId: 'p', body: { onDate: '2026-10-12' } })
// @ts-expect-error not an operation
void lekkin.deleteClub({ clubId: 'c' })

export async function resultsAreTyped() {
  const club = await lekkin.getClub({ clubId: 'c' })
  const name: string = club.name
  // @ts-expect-error not a field of a club
  void club.secretary
  return name
}

export async function freeBusyListsSlots() {
  const { days } = await lekkin.facilityFreeBusy({ clubId: 'c', facilityId: 'p', from: '2026-10-12', to: '2026-10-18' })
  // A pitch is booked by the slot (lekkin#782): each one says whether it is free.
  const free: boolean = days[0]!.slots[0]!.free
  const startsAt: string = days[0]!.slots[0]!.startsAt
  return { free, startsAt }
}

export async function rugbyResultsCarryTries() {
  const fixture = await lekkin.getFixture({ clubId: 'c', fixtureId: 'f' })
  // A rugby result's tries and walkover (lekkin#1149), null elsewhere.
  const tries: number | null = fixture.result!.homeTries
  const awarded: 'home' | 'away' | null = fixture.result!.awardedTo
  // @ts-expect-error awardedTo names a side
  void lekkin.putResult({ clubId: 'c', fixtureId: 'f', body: { homeScore: 0, awayScore: 0, awardedTo: 'nobody' } })
  return { tries, awarded }
}

export async function resultsCarryPlayersFielded() {
  const fixture = await lekkin.getFixture({ clubId: 'c', fixtureId: 'f' })
  // Players each side fielded, for a full-side bonus (lekkin#1155), null when not given.
  const fielded: number | null = fixture.result!.homePlayersFielded
  void lekkin.putResult({ clubId: 'c', fixtureId: 'f', body: { homeScore: 20, awayScore: 10, homePlayersFielded: 15, awayPlayersFielded: null } })
  return { fielded }
}
