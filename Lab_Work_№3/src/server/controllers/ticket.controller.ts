import { BookingService, type BookingRequest } from '../services/booking.service';
import { ReservationError } from '../domain/seat-inventory.policy';

export type ApiResponse = { status: number; body: Record<string, unknown> };

export class TicketController {
  constructor(private readonly bookingService: BookingService) {}

  async reserveSeat(request: BookingRequest): Promise<ApiResponse> {
    try {
      const reservation = await this.bookingService.reserveSeat(request);
      return { status: 201, body: { reservationId: reservation.id, expiresAt: reservation.expiresAt } };
    } catch (error) {
      if (error instanceof ReservationError) {
        return { status: error.code === 'SEAT_UNAVAILABLE' ? 409 : 400, body: { error: error.code } };
      }
      throw error; // Не превращаем сбой БД в ошибку «место занято».
    }
  }
}
