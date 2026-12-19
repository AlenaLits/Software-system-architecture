export type ReserveCommand = {
  concertId: string;
  seatId: string;
  buyerId: string;
  expiresAt: Date;
};

export type Reservation = {
  id: string;
  seatId: string;
  buyerId: string;
  expiresAt: string;
};

// Малый интерфейс: только операция, необходимая сценарию UC-03 (ISP).
export interface TicketRepository {
  reserveAtomically(command: ReserveCommand): Promise<Reservation | null>;
}
