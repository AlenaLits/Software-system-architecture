-- PostgreSQL 16. Минимальная схема для UC-03 с расширением на покупку и возврат.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE
);
CREATE TABLE concerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  concert_id UUID NOT NULL REFERENCES concerts(id),
  row_label TEXT NOT NULL,
  seat_number INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'free' CHECK (status IN ('free','reserved','sold')),
  reserved_until TIMESTAMPTZ NULL,
  active_reservation_id UUID NULL,
  version INT NOT NULL DEFAULT 0,
  UNIQUE(concert_id, row_label, seat_number)
);
CREATE TABLE reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seat_id UUID NOT NULL REFERENCES seats(id),
  buyer_id UUID NOT NULL REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','expired','paid','cancelled'))
);
ALTER TABLE seats ADD CONSTRAINT fk_active_reservation
  FOREIGN KEY(active_reservation_id) REFERENCES reservations(id);
CREATE UNIQUE INDEX one_active_reservation_per_seat
  ON reservations(seat_id) WHERE status = 'active';
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES users(id),
  reservation_id UUID NOT NULL UNIQUE REFERENCES reservations(id),
  status TEXT NOT NULL CHECK (status IN ('pending','paid','cancelled','refunded'))
);
CREATE TABLE tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id),
  seat_id UUID NOT NULL REFERENCES seats(id),
  status TEXT NOT NULL CHECK (status IN ('valid','refunded'))
);
CREATE UNIQUE INDEX one_valid_ticket_per_seat ON tickets(seat_id) WHERE status = 'valid';
-- Истёкшие резервы следует освобождать отдельной транзакционной процедурой
-- после сверки оплаты; обработка оплаты/возврата здесь не реализована.
