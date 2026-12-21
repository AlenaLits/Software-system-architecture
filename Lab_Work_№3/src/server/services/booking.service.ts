import { SeatInventoryPolicy, ReservationError } from '../domain/seat-inventory.policy';
import type { ReservationTtlPolicy } from '../domain/reservation-ttl.policy';
import type { TicketRepository, Reservation } from '../repositories/ticket.repository';

export type BookingRequest = { concertId: string; seatId: string; buyerId: string };
export type Clock = () => Date;

export class BookingService {
  constructor(
    private readonly repository: TicketRepository,
    private readonly inventoryPolicy: SeatInventoryPolicy,
    private readonly ttlPolicy: ReservationTtlPolicy,
    private readonly clock: Clock = () => new Date(),
  ) {}

  async reserveSeat(request: BookingRequest): Promise<Reservation> {
    this.inventoryPolicy.validateIdentifiers(request.concertId, request.seatId, request.buyerId);
    const expiresAt = this.ttlPolicy.expiresAt(this.clock());
    const reservation = await this.repository.reserveAtomically({ ...request, expiresAt });
    if (reservation === null) throw new ReservationError('SEAT_UNAVAILABLE');
    return reservation;
  }
}
