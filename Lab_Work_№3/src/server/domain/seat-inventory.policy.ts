export class ReservationError extends Error {
  constructor(public readonly code: 'INVALID_REQUEST' | 'SEAT_UNAVAILABLE') {
    super(code === 'INVALID_REQUEST' ? 'Некорректный запрос резервирования' : 'Место недоступно');
  }
}

// Правила предметной области не обращаются к БД.
export class SeatInventoryPolicy {
  validateIdentifiers(concertId: string, seatId: string, buyerId: string): void {
    if (![concertId, seatId, buyerId].every(value => value.trim().length > 0)) {
      throw new ReservationError('INVALID_REQUEST');
    }
  }
}
