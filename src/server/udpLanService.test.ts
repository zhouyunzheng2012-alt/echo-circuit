import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { UdpLanService } from './udpLanService';
import { GameRoom } from './gameRoom';

function waitMs(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

test('UdpLanService broadcasts & discovers LAN sessions via real UDP4 sockets and syncs sequenced state', async () => {
  const room = new GameRoom('UDP9', { roomName: 'Wi-Fi Test Room', broadcasting: true });
  room.addPlayer('host1', 'HostAlice', 'lyn');

  const hostService = new UdpLanService(
    {
      getHostedSummaries: () => [room.getSummary('http://127.0.0.1:3000')],
      getPrimaryHostUrl: () => 'http://127.0.0.1:3000',
      onUdpJoin: (code, playerId, name, heroId) => {
        if (code !== room.code) return false;
        return Boolean(room.addPlayer(playerId, name, heroId));
      },
      onUdpInput: (code, playerId, input) => {
        if (code === room.code) {
          room.applyInput(playerId, input);
        }
      },
    },
    { discoveryPort: 0, syncPort: 0, instanceId: 'host_inst' },
  );

  const clientService = new UdpLanService(
    {
      getHostedSummaries: () => [],
      getPrimaryHostUrl: () => 'http://127.0.0.1:3001',
      onUdpInput: () => {},
    },
    { discoveryPort: 0, syncPort: 0, instanceId: 'client_inst' },
  );

  const hostInfo = await hostService.start();
  const clientInfo = await clientService.start();
  assert.equal(hostInfo.active, true);
  assert.equal(clientInfo.active, true);
  assert.ok(hostInfo.discoveryPort > 0);
  assert.ok(hostInfo.syncPort > 0);

  // 1. Client sends a real UDP discovery PROBE to host's UDP discovery port -> host replies with BEACON
  clientService.sendDiscoveryProbe(hostInfo.discoveryPort, '127.0.0.1');
  await waitMs(120);

  const discovered = clientService.getRemoteDiscoveredRooms();
  assert.equal(discovered.length, 1);
  assert.equal(discovered[0].code, 'UDP9');
  assert.equal(discovered[0].roomName, 'Wi-Fi Test Room');
  assert.equal(discovered[0].source, 'udp-lan');
  assert.equal(discovered[0].udpSyncPort, hostInfo.syncPort);

  // 2. Raw UDP peer joins, sends sequenced inputs (including out-of-order packet), and receives UDP STATE snapshot
  const peerSock = dgram.createSocket('udp4');
  const receivedOps: Record<string, unknown>[] = [];
  peerSock.on('message', (buf) => {
    receivedOps.push(JSON.parse(buf.toString('utf8')));
  });

  await new Promise<void>((resolve) => peerSock.bind(0, '127.0.0.1', () => resolve()));

  const sendUdp = (obj: unknown) =>
    new Promise<void>((resolve, reject) => {
      const data = Buffer.from(JSON.stringify(obj), 'utf8');
      peerSock.send(data, hostInfo.syncPort, '127.0.0.1', (err) =>
        err ? reject(err) : resolve(),
      );
    });

  await sendUdp({ op: 'PING', ts: 12345 });
  await sendUdp({ op: 'JOIN', code: 'UDP9', playerId: 'udp_p2', name: 'UdpGuest', heroId: 'crow' });
  await waitMs(80);

  assert.equal(room.players.size, 2);
  assert.equal(hostService.getUdpPeerCount('UDP9'), 1);

  // Ready guest & start match so combat runs
  room.toggleReady('udp_p2');
  assert.equal(room.startRun('host1', true), true);

  // Send seq 10 (move +X), then stale out-of-order seq 7 (move -X) which must be ignored
  await sendUdp({
    op: 'INPUT',
    code: 'UDP9',
    playerId: 'udp_p2',
    input: { seq: 10, moveX: 1, moveZ: 0, aimX: 5, aimZ: 0, attacking: false },
  });
  await sendUdp({
    op: 'INPUT',
    code: 'UDP9',
    playerId: 'udp_p2',
    input: { seq: 7, moveX: -1, moveZ: 0, aimX: -5, aimZ: 0, attacking: false },
  });
  await waitMs(80);

  room.step(1 / 30);
  const snap = room.getSnapshot(false);
  hostService.broadcastSnapshotUdp('UDP9', snap);
  await waitMs(80);

  const pong = receivedOps.find((m) => m.op === 'PONG');
  const joined = receivedOps.find((m) => m.op === 'JOINED');
  const stateMsg = receivedOps.find((m) => m.op === 'STATE') as
    | { players: { id: string; lastProcessedSeq: number; vx: number }[] }
    | undefined;

  assert.ok(pong, 'Expected UDP PONG response');
  assert.ok(joined, 'Expected UDP JOINED ack');
  assert.ok(stateMsg, 'Expected UDP STATE snapshot broadcast');
  const p2State = stateMsg!.players.find((p) => p.id === 'udp_p2');
  assert.ok(p2State);
  assert.equal(p2State!.lastProcessedSeq, 10);
  assert.ok(p2State!.vx > 0, 'Stale UDP seq 7 must not overwrite seq 10 velocity');

  await new Promise<void>((resolve) => peerSock.close(() => resolve()));
  await hostService.stop();
  await clientService.stop();
});
