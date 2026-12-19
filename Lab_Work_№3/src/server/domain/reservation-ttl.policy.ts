// Интерфейс позволяет расширять политику срока без изменения BookingService (OCP, DIP).
export interface ReservationTtlPolicy {
  expiresAt(now: Date): Date;
}

export class FixedTenMinuteTtlPolicy implements ReservationTtlPolicy {
  expiresAt(now: Date): Date {
    return new Date(now.getTime() + 10 * 60 * 1000);
  }
}
