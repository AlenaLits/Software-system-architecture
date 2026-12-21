import type { Reservation, ReserveCommand, TicketRepository } from './ticket.repository';

// Драйвер PostgreSQL внедряется через абстракцию: в рабочем окружении это клиент pg.
export interface QueryClient {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string, params?: readonly unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
  release(): void;
}
export interface QueryPool { connect(): Promise<QueryClient> }

type IdRow = { id: string };

export class PgTicketRepository implements TicketRepository {
  constructor(private readonly pool: QueryPool) {}

  async reserveAtomically(command: ReserveCommand): Promise<Reservation | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // UPDATE с условием обеспечивает одну успешную операцию даже при конкуренции.
      // Параметры передаются отдельно, без конкатенации пользовательского SQL.
      const updated = await client.query<IdRow>(`
        UPDATE seats
        SET status = 'reserved', reserved_until = $3, version = version + 1
        WHERE id = $2 AND concert_id = $1
          AND (status = 'free' OR
               (status = 'reserved' AND reserved_until <= NOW()))
        RETURNING id
      `, [command.concertId, command.seatId, command.expiresAt]);
      if (updated.rowCount !== 1) {
        await client.query('ROLLBACK');
        return null;
      }
      // Снимаем статус active у старого истёкшего резерва (если он был).
      await client.query(`
        UPDATE reservations SET status = 'expired'
        WHERE seat_id = $1 AND status = 'active' AND expires_at <= NOW()
      `, [command.seatId]);
      const created = await client.query<IdRow>(`
        INSERT INTO reservations (seat_id, buyer_id, expires_at, status)
        VALUES ($1, $2, $3, 'active') RETURNING id
      `, [command.seatId, command.buyerId, command.expiresAt]);
      const reservationId = created.rows[0].id;
      await client.query('UPDATE seats SET active_reservation_id = $1 WHERE id = $2',
        [reservationId, command.seatId]);
      await client.query('COMMIT');
      return { id: reservationId, seatId: command.seatId,
        buyerId: command.buyerId, expiresAt: command.expiresAt.toISOString() };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
