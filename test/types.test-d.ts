// Compile-time checks, run by `npm run typecheck`. Each @ts-expect-error must
// be an error, or tsc fails: the generated methods must stay strictly typed.
import { Lekkin } from '../src/index.js'

declare const lekkin: Lekkin

// @ts-expect-error clubId is required
void lekkin.getClub({})
// @ts-expect-error bookPitch needs a body
void lekkin.bookPitch({ clubId: 'c', pitchId: 'p' })
// @ts-expect-error the body is checked against the spec
void lekkin.bookPitch({ clubId: 'c', pitchId: 'p', body: { onDate: '2026-10-12' } })
// @ts-expect-error not an operation
void lekkin.deleteClub({ clubId: 'c' })

export async function resultsAreTyped() {
  const club = await lekkin.getClub({ clubId: 'c' })
  const name: string = club.name
  // @ts-expect-error not a field of a club
  void club.secretary
  return name
}
