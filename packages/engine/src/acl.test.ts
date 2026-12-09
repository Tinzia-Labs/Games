import { describe, expect, it } from 'vitest'
import {
  type RelayGrant,
  canRead,
  canSubscribe,
  canWrite,
  isAudienceId,
  splitRoomAddress,
  viewerIdFor,
} from './acl'
import { addr, patterns } from './addresses'
import { playerId } from './identity'

const R = 'ABCD'
const OTHER = 'WXYZ'
const me = playerId(R, 'Robin')
const them = playerId(R, 'Sam')
const host: RelayGrant = { room: R, role: 'host', sub: 'host' }
const player: RelayGrant = { room: R, role: 'player', sub: me }
const aud: RelayGrant = { room: R, role: 'audience', sub: `aud_${R}_abc123` }
const tv: RelayGrant = { room: R, role: 'display', sub: `aud_${R}_tv0001` }

describe('splitRoomAddress', () => {
  it('rejects addresses outside a room or with traversal / wildcards', () => {
    expect(splitRoomAddress('/doot/ABCD/phase')).toEqual({ room: 'ABCD', rest: ['phase'] })
    expect(splitRoomAddress('/other/ABCD/phase')).toBeNull()
    expect(splitRoomAddress('/doot/abcd/phase')).toBeNull()
    expect(splitRoomAddress('/doot/ABCD/../WXYZ/phase')).toBeNull()
    expect(splitRoomAddress('/doot/ABCD//phase')).toBeNull()
    expect(splitRoomAddress('/doot/ABCD/input/*/p_x')).toBeNull()
    expect(splitRoomAddress('/doot/ABC1/phase')).toBeNull()
  })
})

describe('cross-room isolation', () => {
  it('no role reads, writes or subscribes outside its own room', () => {
    for (const g of [host, player, aud, tv]) {
      expect(canRead(g, addr.phase(OTHER))).toBe(false)
      expect(canWrite(g, addr.phase(OTHER))).toBe(false)
      expect(canWrite(g, addr.input(OTHER, 0, g.sub))).toBe(false)
      expect(canSubscribe(g, '/doot/**')).toBe(false)
      expect(canSubscribe(g, '/doot/*/phase')).toBe(false)
      expect(canSubscribe(g, `/doot/${OTHER}/**`)).toBe(false)
      expect(canSubscribe(g, '/**')).toBe(false)
      expect(canSubscribe(g, `/doot/${R}/**`)).toBe(true)
    }
  })

  it('rejects malformed subscription patterns', () => {
    expect(canSubscribe(player, `/doot/${R}/**/phase`)).toBe(false)
    expect(canSubscribe(player, `/doot/${R}/in*`)).toBe(false)
    expect(canSubscribe(player, `/doot/${R}/../${OTHER}/phase`)).toBe(false)
    expect(canSubscribe(player, `/doot/${R}X/phase`)).toBe(false)
    expect(canSubscribe(player, patterns.allInputs(R))).toBe(true) // filtered per delivery
  })
})

describe('host', () => {
  it('reads and writes everything in its room', () => {
    for (const a of [
      addr.phase(R),
      addr.resultsSummary(R),
      addr.roundAnswer(R, 2),
      addr.input(R, 0, me),
      addr.hostSession(R),
    ]) {
      expect(canRead(host, a)).toBe(true)
      expect(canWrite(host, a)).toBe(true)
    }
  })
})

describe('player', () => {
  it('cannot modify game state, scores, answers or results', () => {
    for (const a of [
      addr.meta(R),
      addr.config(R),
      addr.phase(R),
      addr.roundIndex(R),
      addr.roundState(R),
      addr.roundDeadline(R),
      addr.roundAnswer(R, 0),
      addr.roundContent(R, 0),
      addr.roundReveal(R, 0),
      addr.roundContentForPlayer(R, 0, me),
      addr.resultsSummary(R),
      addr.standings(R),
      addr.roster(R),
      addr.hostSession(R),
      addr.hostPing(R),
      addr.controlDriver(R),
      addr.media(R, 'k'),
    ]) {
      expect(canWrite(player, a), a).toBe(false)
    }
  })

  it('writes only its own identity-scoped addresses', () => {
    expect(canWrite(player, addr.input(R, 3, me))).toBe(true)
    expect(canWrite(player, addr.input(R, 3, them))).toBe(false)
    expect(canWrite(player, addr.playerProfile(R, me))).toBe(true)
    expect(canWrite(player, addr.playerProfile(R, them))).toBe(false)
    expect(canWrite(player, addr.playerPing(R, them))).toBe(false)
    expect(canWrite(player, addr.playerTeam(R, me))).toBe(true)
    expect(canWrite(player, addr.audienceVote(R, 0, me))).toBe(false)
    expect(canWrite(player, addr.controlCommand(R))).toBe(true)
  })

  it('custom channels: own pid-keyed keys only, never host-assigned ones', () => {
    expect(canWrite(player, addr.extra(R, `pick/2/${me}`))).toBe(true)
    expect(canWrite(player, addr.extra(R, `pick/2/${them}`))).toBe(false)
    expect(canWrite(player, addr.extra(R, `drive/${me}/cmd`))).toBe(true)
    expect(canWrite(player, addr.extra(R, `smack/7/${me}/${them}`))).toBe(true)
    expect(canWrite(player, addr.extra(R, `smack/7/${them}/${me}`))).toBe(false)
    expect(canWrite(player, addr.extra(R, `seat/${me}`))).toBe(false)
    expect(canWrite(player, addr.extra(R, `assign/${me}`))).toBe(false)
    expect(canWrite(player, addr.extra(R, `tele/${me}`))).toBe(false)
    expect(canWrite(player, addr.extra(R, 'show'))).toBe(false)
    expect(canWrite(player, addr.extra(R, 'battle'))).toBe(false)
    const mine = viewerIdFor(me, 'abc123')
    const tvs = viewerIdFor(tv.sub, 'abc123')
    expect(canWrite(player, addr.extra(R, `rtc/hello/${mine}`))).toBe(true)
    expect(canWrite(player, addr.extra(R, `rtc/${mine}/ice-view`))).toBe(true)
    // Another viewer's (the TV's) id: no forged answer / ICE / hello on its behalf.
    expect(canWrite(player, addr.extra(R, `rtc/${tvs}/answer`))).toBe(false)
    expect(canWrite(player, addr.extra(R, `rtc/${tvs}/ice-view`))).toBe(false)
    expect(canWrite(player, addr.extra(R, `rtc/hello/${tvs}`))).toBe(false)
    expect(canWrite(player, addr.extra(R, `rtc/${viewerIdFor(them, 'abc')}/answer`))).toBe(false)
    expect(canWrite(player, addr.extra(R, 'rtc/vabc123/answer'))).toBe(false)
    expect(canWrite(player, addr.extra(R, `rtc/${mine}/answer`))).toBe(true)
    expect(canWrite(player, addr.extra(R, `rtc/${mine}/offer`))).toBe(false)
    expect(canWrite(player, addr.extra(R, `rtc/${mine}/ice-host`))).toBe(false)
  })

  it("reads shared state but never another player's private channels", () => {
    expect(canRead(player, addr.phase(R))).toBe(true)
    expect(canRead(player, addr.roundAnswer(R, 0))).toBe(true) // published only at reveal
    expect(canRead(player, addr.input(R, 0, me))).toBe(true)
    expect(canRead(player, addr.input(R, 0, them))).toBe(false)
    expect(canRead(player, addr.roundContentForPlayer(R, 0, me))).toBe(true)
    expect(canRead(player, addr.roundContentForPlayer(R, 0, them))).toBe(false)
    expect(canRead(player, addr.extra(R, `ans/1/${them}`))).toBe(false)
    expect(canRead(player, addr.extra(R, `ans/1/${me}`))).toBe(true)
    expect(canRead(player, addr.hostSession(R))).toBe(false)
    expect(canRead(player, addr.hostPing(R))).toBe(true)
    expect(canRead(player, addr.playerProfile(R, them))).toBe(true)
  })
})

describe('audience and display', () => {
  it('audience writes only its own ping and votes', () => {
    expect(canWrite(aud, addr.audiencePing(R, aud.sub))).toBe(true)
    expect(canWrite(aud, addr.audiencePing(R, `aud_${R}_zzz`))).toBe(false)
    expect(canWrite(aud, addr.audienceVote(R, 1, aud.sub))).toBe(true)
    expect(canWrite(aud, addr.audienceVote(R, 1, `aud_${R}_zzz`))).toBe(false)
    expect(canWrite(aud, addr.input(R, 1, me))).toBe(false)
    expect(canWrite(aud, addr.phase(R))).toBe(false)
    expect(canRead(aud, addr.input(R, 1, me))).toBe(false)
    expect(canRead(aud, addr.audienceVote(R, 1, aud.sub))).toBe(true)
  })

  it('display is read-only apart from heartbeat and stream signalling', () => {
    expect(canWrite(tv, addr.audiencePing(R, tv.sub))).toBe(true)
    expect(canWrite(tv, addr.audienceVote(R, 1, tv.sub))).toBe(false)
    expect(canWrite(tv, addr.extra(R, `rtc/${viewerIdFor(tv.sub, 'tv1')}/ice-view`))).toBe(true)
    expect(canWrite(tv, addr.extra(R, `rtc/${viewerIdFor(aud.sub, 'tv1')}/ice-view`))).toBe(false)
    expect(canWrite(tv, addr.extra(R, 'show'))).toBe(false)
    expect(canRead(tv, addr.standings(R))).toBe(true)
    expect(canRead(tv, addr.input(R, 0, me))).toBe(false)
  })

  it('validates audience ids against the room', () => {
    expect(isAudienceId(`aud_${R}_abc`, R)).toBe(true)
    expect(isAudienceId(`aud_${OTHER}_abc`, R)).toBe(false)
    expect(isAudienceId('aud_ABCD_', R)).toBe(false)
  })
})
