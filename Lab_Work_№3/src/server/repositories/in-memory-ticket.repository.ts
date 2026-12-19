import type { TicketRepository, ReserveCommand, Reservation } from './ticket.repository';

// Учебный заменитель PostgreSQL для запуска без внешней БД.
// Синхронный участок проверки и записи не содержит await: в одном Node.js процессе он атомарен.
// НЕ использовать для нескольких процессов или как замену транзакциям PostgreSQL в продакшене.
export class InMemoryTicketRepository implements TicketRepository {
  private readonly seats = new Map<string, { reservation: Reservation; status: 'reserved' | 'sold' }>();
  private counter = 0;

  async reserveAtomically(command: ReserveCommand): Promise<Reservation | null> {
    const key = `${command.concertId}:${command.seatId}`;
    const existing = this.seats.get(key);
    if (existing && (existing.status === 'sold' || Date.parse(existing.reservation.expiresAt) > Date.now())) {
      return null;
    }
    const reservation: Reservation = {
      id: `test-res-${++this.counter}`, seatId: command.seatId,
      buyerId: command.buyerId, expiresAt: command.expiresAt.toISOString(),
    };
    this.seats.set(key, { reservation, status: 'reserved' });
    return reservation;
  }
}
