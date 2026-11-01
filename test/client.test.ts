import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { BASE_URLS, Lekkin, LekkinError, OPERATIONS } from '../src/index.js'
import { startStub, type Stub } from './stub-server.js'

const CLUB = '11111111-1111-4111-8111-111111111111'
const FACILITY = '22222222-2222-4222-8222-222222222222'

let stub: Stub
before(async () => {
  stub = await startStub()
})
after(async () => {
  await stub.close()
})

const client = (apiKey = 'lk_test_abc') => new Lekkin({ apiKey, baseUrl: stub.url })

describe('base URL', () => {
  it('a live key calls the live API', () => {
    assert.equal(new Lekkin({ apiKey: 'lk_live_x' }).baseUrl, BASE_URLS.live)
    assert.equal(BASE_URLS.live, 'https://api.lekkin.app')
  })

  it('a test key calls the sandbox', () => {
    assert.equal(new Lekkin({ apiKey: 'lk_test_x' }).baseUrl, BASE_URLS.sandbox)
    assert.equal(BASE_URLS.sandbox, 'https://api.sandbox.lekkin.app')
  })

  it('an explicit environment agreeing with the key is accepted', () => {
    assert.equal(new Lekkin({ apiKey: 'lk_test_x', environment: 'sandbox' }).baseUrl, BASE_URLS.sandbox)
  })

  it('refuses a key in the other environment, which the API would reject', () => {
    assert.throws(() => new Lekkin({ apiKey: 'lk_live_x', environment: 'sandbox' }), /live key/)
    assert.throws(() => new Lekkin({ apiKey: 'lk_test_x', environment: 'live' }), /sandbox key/)
  })

  it('an unrecognised key needs an environment or a base URL', () => {
    assert.throws(() => new Lekkin({ apiKey: 'something' }), /environment/)
    assert.equal(new Lekkin({ apiKey: 'something', environment: 'live' }).baseUrl, BASE_URLS.live)
  })

  it('baseUrl wins, without its trailing slash', () => {
    assert.equal(new Lekkin({ apiKey: 'lk_live_x', baseUrl: 'https://api.lekkin.local/' }).baseUrl, 'https://api.lekkin.local')
  })

  it('needs a key', () => {
    assert.throws(() => new Lekkin({ apiKey: '' }), /apiKey/)
  })
})

describe('requests', () => {
  it('sends the key as a bearer token', async () => {
    stub.reply({ status: 200, body: { id: CLUB, name: 'Riverside FC', shortName: null, sport: 'football', colours: { primary: null, secondary: null } } })
    await client('lk_test_secret').getClub({ clubId: CLUB })
    const req = stub.requests.at(-1)!
    assert.equal(req.headers.authorization, 'Bearer lk_test_secret')
    assert.equal(req.headers.accept, 'application/json')
  })

  it('round-trips a typed read: path, query and the parsed body', async () => {
    const fixture = { id: 'f1', kickoffAt: '2026-10-11T10:00:00Z', status: 'scheduled' }
    stub.reply({ status: 200, body: { items: [fixture] } })
    const { items } = await client().listFixtures({ clubId: CLUB, status: 'scheduled', from: '2026-10-01', teamId: undefined })
    const req = stub.requests.at(-1)!
    assert.equal(req.method, 'GET')
    assert.equal(req.url, `/v1/clubs/${CLUB}/fixtures?status=scheduled&from=2026-10-01`)
    // Typed: `items` is the spec's fixture array, so `.status` is a string.
    const status: string = items[0]!.status
    assert.equal(status, 'scheduled')
  })

  it('sends a JSON body on a write and returns the 201 body', async () => {
    stub.reply({ status: 201, body: { id: 'b1', facilityId: FACILITY, onDate: '2026-10-12', startsAt: '18:30', endsAt: '19:30', status: 'confirmed', fixtureId: null } })
    const booking = await client().bookFacility({
      clubId: CLUB,
      facilityId: FACILITY,
      body: { onDate: '2026-10-12', startsAt: '18:30', endsAt: '19:30' },
    })
    const req = stub.requests.at(-1)!
    assert.equal(req.method, 'POST')
    assert.equal(req.url, `/v1/clubs/${CLUB}/facilities/${FACILITY}/bookings`)
    assert.equal(req.headers['content-type'], 'application/json')
    assert.deepEqual(JSON.parse(req.body), { onDate: '2026-10-12', startsAt: '18:30', endsAt: '19:30' })
    assert.equal(booking.id, 'b1')
  })

  it('asks for a weekly booking: the request body, and the hirer\'s link back', async () => {
    stub.reply({ status: 201, body: { weeks: 7, totalPence: 31500, linkUrl: 'https://facility.lekkin.app/weekly/tok', paymentRequired: true } })
    const asked = await client().requestWeeklyFacility({
      clubId: CLUB,
      facilityId: FACILITY,
      body: { fromDate: '2026-11-07', toDate: '2026-12-19', startsAt: '10:00', endsAt: '11:00', name: 'Walking Football Group', email: 'organiser@example.com' },
    })
    const req = stub.requests.at(-1)!
    assert.equal(req.method, 'POST')
    assert.equal(req.url, `/v1/clubs/${CLUB}/facilities/${FACILITY}/weekly-requests`)
    assert.equal(asked.weeks, 7)
    assert.equal(asked.linkUrl, 'https://facility.lekkin.app/weekly/tok')
    assert.equal(asked.paymentRequired, true)
  })

  it('escapes path parameters', async () => {
    stub.reply({ status: 200, body: {} })
    await client().getClub({ clubId: 'a/b c' })
    assert.equal(stub.requests.at(-1)!.url, '/v1/clubs/a%2Fb%20c')
  })

  it('refuses a missing path parameter before sending anything', async () => {
    const before = stub.requests.length
    await assert.rejects(() => client().getClub({} as { clubId: string }), /needs clubId/)
    assert.equal(stub.requests.length, before)
  })

  it('has a method for every operation in the spec', () => {
    const c = client()
    for (const id of Object.keys(OPERATIONS)) assert.equal(typeof (c as unknown as Record<string, unknown>)[id], 'function', id)
  })
})

describe('errors', () => {
  it('maps the API error body to a LekkinError', async () => {
    stub.reply({ status: 409, body: { statusCode: 409, error: 'Conflict', message: 'That slot is already booked' } })
    const err = await client()
      .bookFacility({ clubId: CLUB, facilityId: FACILITY, body: { onDate: '2026-10-12', startsAt: '18:30', endsAt: '19:30' } })
      .then(() => assert.fail('should have thrown'), (e: unknown) => e)
    assert.ok(err instanceof LekkinError)
    assert.equal(err.status, 409)
    assert.equal(err.error, 'Conflict')
    assert.equal(err.message, 'That slot is already booked')
    assert.equal(err.code, undefined)
  })

  it('carries the code that tells reasons apart', async () => {
    stub.reply({ status: 403, body: { statusCode: 403, error: 'Forbidden', message: 'API access is not enabled for this club', code: 'not_enabled' } })
    await assert.rejects(() => client().listTeams({ clubId: CLUB }), (e: unknown) => {
      assert.ok(e instanceof LekkinError)
      assert.equal(e.status, 403)
      assert.equal(e.code, 'not_enabled')
      return true
    })
  })

  it('a body that is not JSON still gives a status and a message', async () => {
    stub.reply({ status: 502, raw: 'Bad Gateway' })
    await assert.rejects(() => client().listFacilities({ clubId: CLUB }), (e: unknown) => {
      assert.ok(e instanceof LekkinError)
      assert.equal(e.status, 502)
      assert.equal(e.body, 'Bad Gateway')
      assert.ok(e.message.length > 0)
      return true
    })
  })
})
