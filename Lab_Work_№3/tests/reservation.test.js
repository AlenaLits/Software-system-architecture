const assert = require('node:assert/strict');
const { TicketController } = require('../dist/controllers/ticket.controller');
const { BookingService } = require('../dist/services/booking.service');
const { SeatInventoryPolicy } = require('../dist/domain/seat-inventory.policy');
const { FixedTenMinuteTtlPolicy } = require('../dist/domain/reservation-ttl.policy');
const { InMemoryTicketRepository } = require('../dist/repositories/in-memory-ticket.repository');

function setup(repository = new InMemoryTicketRepository()) {
  return new TicketController(new BookingService(repository, new SeatInventoryPolicy(),
    new FixedTenMinuteTtlPolicy()));
}
async function main() {
  const controller = setup();
  const requests = Array.from({ length: 1000 }, (_, i) => controller.reserveSeat({
    concertId: 'concert-1', seatId: 'seat-15', buyerId: `buyer-${i}`,
  }));
  const results = await Promise.all(requests);
  assert.equal(results.filter(x => x.status === 201).length, 1);
  assert.equal(results.filter(x => x.status === 409).length, 999);
  const invalid = await controller.reserveSeat({ concertId: '', seatId: 'seat-1', buyerId: 'buyer-1' });
  assert.equal(invalid.status, 400);
  const otherSeat = await controller.reserveSeat({ concertId: 'concert-1', seatId: 'seat-16', buyerId: 'buyer-1' });
  assert.equal(otherSeat.status, 201);
  // LSP: сервис работает с любой реализацией TicketRepository, соблюдающей тот же контракт.
  const alwaysBusy = { async reserveAtomically() { return null; } };
  const occupied = await setup(alwaysBusy).reserveSeat({ concertId: 'c', seatId: 's', buyerId: 'b' });
  assert.equal(occupied.status, 409);
  console.log('PASS: 1000 запросов -> 1 резерв, 999 конфликтов; проверка 400; другое место; LSP');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
