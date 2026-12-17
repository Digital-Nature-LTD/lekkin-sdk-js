# LEKKIN SDK for JavaScript and TypeScript

A typed client for the LEKKIN public API (`/v1`): read a club's teams, squads,
fixtures, results and facilities, and add players, record availability, submit
results and book facilities, from your own website or systems.

The types are **generated from the API's OpenAPI spec**, so every method, its
parameters and its response match the API exactly. No runtime dependencies; it
uses the platform `fetch` (Node 20+, Deno, Bun, edge runtimes).

> **Server-side only.** An API key acts for the club. Never ship one to a
> browser or a mobile app.

## Install

The package isn't on npm yet (see [Publishing](#publishing)). Until it is,
install it from GitHub at a tag:

```bash
npm install github:Digital-Nature-LTD/lekkin-sdk-js#v2.4.1
```

npm builds it on install. It imports as `@lekkin/sdk`.

## Authentication

Every request carries one of the club's API keys as a bearer token. A club
admin creates an integration in LEKKIN's Developers app, gives it the
permissions it needs, and issues a key. A key can only do what its integration
was given, at its own club.

```ts
import { Lekkin } from '@lekkin/sdk'

const lekkin = new Lekkin({ apiKey: process.env.LEKKIN_API_KEY! })
```

## Sandbox and live

The key decides which API you talk to:

| Key | API | Base URL |
|---|---|---|
| `lk_live_…` | live | `https://api.lekkin.app` |
| `lk_test_…` | sandbox | `https://api.sandbox.lekkin.app` |

A key only works in its own environment, so the client picks the base URL from
the key's prefix. Two options override it:

```ts
// Say which environment you mean; naming the one the key does not belong to throws.
new Lekkin({ apiKey, environment: 'sandbox' })

// Any other URL: a local API, a proxy, a test stub.
new Lekkin({ apiKey, baseUrl: 'http://localhost:8080' })
```

`fetch` can be passed too, e.g. to add a timeout or logging.

The sandbox holds a copy of your club with made-up data: teams, squads,
fixtures (some with results) and a pitch or court with bookings. It plays your
club's sport, so a netball club's copy has netball teams, scores and a court.

## Calling the API

Every `/v1` operation is a method named by its `operationId`. Path and query
parameters sit side by side in one object; a request body goes under `body`.
Each method resolves to the response body, typed.

### Clubs

```ts
const club = await lekkin.getClub({ clubId })
console.log(club.name, club.colours.primary)
```

`sport` (on a club and on each team) is `football`, `netball` or `rugby_union`.
More sports may be added, so treat a value you don't know as a sport your site
doesn't show yet rather than an error.

### Teams and squads

```ts
const { items: teams } = await lekkin.listTeams({ clubId })
const { items: squad } = await lekkin.listSquad({ clubId, teamId: teams[0].id })
// A player is a name and a squad number.
```

### Fixtures and results

```ts
const { items: fixtures } = await lekkin.listFixtures({
  clubId,
  teamId,
  status: 'scheduled',
  from: '2026-10-01T00:00:00Z',
})
const fixture = await lekkin.getFixture({ clubId, fixtureId })

await lekkin.putResult({
  clubId,
  fixtureId,
  body: { homeScore: 3, awayScore: 1 },
})

// Rugby union: each side's tries, which a league's try bonus counts.
await lekkin.putResult({
  clubId,
  fixtureId,
  body: { homeScore: 24, awayScore: 17, homeTries: 4, awayTries: 2 },
})
```

A rugby result also carries `homeTries` and `awayTries`, and `awardedTo` for a
walkover (the side awarded the match, recorded 0–0). They are `null` in other
sports, or when not recorded.

In a league that gives a bonus for fielding a full side (the RFU's 15 at women's
Level 5 and below), send `homePlayersFielded` and `awayPlayersFielded` for a side
whose team sheet isn't in LEKKIN. A side's team sheet counts first. Both are `null`
when not given.

### Availability

```ts
await lekkin.setAvailability({
  clubId,
  fixtureId,
  personId,
  body: { status: 'unavailable', note: 'On holiday' },
})
```

### Players

```ts
await lekkin.addPlayer({
  clubId,
  body: {
    teamId,
    player: { givenName: 'Sam', familyName: 'Patel', squadNumber: 9 },
    guardian: { givenName: 'Priya', familyName: 'Patel', email: 'priya@example.com' },
  },
})
```

Give each person a `givenName` and `familyName`. Add `displayName` only if they're known by another name (`displayName: 'Ronaldinho'`). A `displayName` on its own still works, as before: it is taken as the full name and split on its first space.

A `squadNumber` another current member of that team already wears is refused: `409` with `code` `number-taken` and the team's `takenNumbers` in the body, and nobody is added. Choose another number, or leave it off.

### Facilities and bookings

```ts
const { items: facilities } = await lekkin.listFacilities({ clubId })
// Each facility carries `media` (its photos and videos, in the club's order) and `venueMedia`
// (its ground's). A photo has `url` and `thumbUrl`; a video has `youtubeId`, to embed
// from https://www.youtube-nocookie.com/embed/<youtubeId>.
const { days } = await lekkin.facilityFreeBusy({ clubId, facilityId, from: '2026-10-12', to: '2026-10-18' })
const { items: bookings } = await lekkin.listFacilityBookings({ clubId, facilityId, from: '2026-10-12' })

// A facility is booked by the SLOT: each day lists the facility's booking slots,
// free or taken. Book one free slot, its start and end exactly.
const slot = days[0].slots.find((s) => s.free)
const booking = await lekkin.bookFacility({
  clubId,
  facilityId,
  body: { onDate: days[0].date, startsAt: slot.startsAt, endsAt: slot.endsAt },
})
```

A time that isn't one of the facility's slots is refused with a `400`, and a taken slot with a `409`. A booking that runs to midnight ends at `24:00` (never a start); read it as the end of that day, which is 00:00 on the next. Slots are set by the club (each set of hours has its own length and a gap between slots), so read them rather than assuming hours.

**A flexible facility** has no slots: it is open for a window and booked at a start and length the hirer chooses, within the club's rules (a shortest and longest booking, the lengths offered, the mark starts snap to, and a gap kept between bookings). Its days carry `flexible.lengths`: each length it offers, with the start times still free.

```ts
const day = days[0]
if (day.flexible) {
  const hour = day.flexible.lengths.find((l) => l.lengthMinutes === 60)
  const startsAt = hour?.startsAt[0] // e.g. '09:30:00'
  // endsAt is startsAt plus the length; book it as above.
}
```

For a facility let by slots, `flexible` is `null`.

**The same slot every week**, as a hirer asks through the club's own booking widget: a request the club approves or declines, never a booking yet. Every week is checked first; one that isn't a slot is a `400`, one already taken a `409`, each naming the week.

```ts
const asked = await lekkin.requestWeeklyFacility({
  clubId,
  facilityId,
  body: {
    fromDate: '2026-11-07', // the weekday every week falls on
    toDate: '2026-12-19',
    startsAt: '10:00',
    endsAt: '11:00',
    name: 'Walking Football Group',
    email: 'organiser@example.com',
  },
})
// asked.weeks, asked.totalPence, and asked.linkUrl: the hirer's own page, where
// they save a card or Direct Debit (each week is taken automatically), withdraw,
// or cancel weeks.
if (asked.paymentRequired) {
  // The club needs a way to pay first: the request reaches it only once the
  // hirer saves one at linkUrl, and lapses after 48 hours. Send them there now.
}
```

Every method carries the spec's summary as its documentation, so your editor
shows what each one does. `lekkin.call('getClub', { clubId })` is the same call
by name.

### Types

The spec's shapes are exported for your own code:

```ts
import type { OperationResult, OperationArgs } from '@lekkin/sdk'

type Fixture = OperationResult<'getFixture'>
type NewBooking = OperationArgs<'bookFacility'>['body']
```

`paths`, `operations` and `components` (openapi-typescript's output) are
exported too.

## Errors

Any status outside 2xx throws a `LekkinError` carrying the HTTP `status`, the
API's own `message`, the HTTP reason in `error`, and a `code` where the API
needs to tell reasons apart (e.g. `not_enabled` when the club has not turned
API access on). The parsed body is on `body`.

```ts
import { LekkinError } from '@lekkin/sdk'

try {
  await lekkin.bookFacility({ clubId, facilityId, body })
} catch (e) {
  if (e instanceof LekkinError && e.status === 409) {
    // the slot is taken
  }
  throw e
}
```

What the statuses mean: `401` no key, an unknown or revoked key, or a key from
the other environment; `403` the key may not do this here, or API access is not
enabled; `400` a request the API refused (e.g. booking outside a facility's open
hours); `402` the club lacks the add-on the operation needs (facility booking);
`409` a conflict (the slot is taken, or the squad number is, `number-taken`). A network failure throws whatever `fetch`
throws.

## The `/v1` compatibility promise

`/v1` is a separate, curated set of routes kept stable for outside systems,
which cannot be redeployed when LEKKIN changes its mind. Within `/v1`:

- a published response shape only **grows**: new fields and new operations may
  appear, so ignore fields you do not know;
- nothing is removed or retyped; a change like that is a new API version
  (`/v2`), and `/v1` keeps working.

## Versions

Every `2.x` release talks to `/v1`, and versions follow semantic versioning:

- a **minor** release follows the `/v1` spec growing (a new operation or
  field);
- a **patch** release fixes the client or its packaging;
- a **major** release changes the client in a way that can break your code.
  `2.0.0` was one: pitches became facilities, and their methods were renamed.

As the spec only grows, upgrading within a major version never breaks your
code. A new API version (`/v2`) would be a new major version of this package.

## Development

```bash
npm install
npm run typecheck     # includes test/types.test-d.ts, which pins the typing
npm test              # against a local stub server, never a real API
npm run build
```

The spec is committed in `spec/openapi.json`; everything in `src/generated/` is
derived from it. To pick up a new version of the API:

```bash
npm run update-spec   # fetches https://api.lekkin.app/v1/openapi.json and regenerates
# or from another API:
LEKKIN_SPEC_URL=https://api.lekkin.local/v1/openapi.json npm run update-spec
```

Then read the diff and release per [Versions](#versions). CI fails if
`src/generated/` does not match the committed spec, so never edit it by hand.

## Publishing

Each release is published to npm as `@lekkin/sdk` by
`.github/workflows/publish.yml` when its version tag is pushed:

1. Bump `version` in `package.json` (see [Versions](#versions)) and merge.
2. Tag the merge commit `v<version>` and push the tag.
3. The job runs the checks again, makes sure the tag matches `package.json`,
   builds and publishes with provenance. It signs in to npm by trusted
   publishing, so no npm token is kept in this repository.
4. Check the new version shows on [npm](https://www.npmjs.com/package/@lekkin/sdk).

It isn't on npm yet: the first release waits for npm to be set up for it.

## Licence

MIT. See [LICENSE](LICENSE).
