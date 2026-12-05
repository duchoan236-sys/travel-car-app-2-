CREATE TABLE IF NOT EXISTS public.wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('driver', 'platform')),
  available_balance BIGINT NOT NULL DEFAULT 0,
  locked_balance BIGINT NOT NULL DEFAULT 0,
  credit_limit BIGINT NOT NULL DEFAULT -500000,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT wallets_owner_role_unique UNIQUE (owner_id, role),
  CONSTRAINT wallets_credit_limit_nonpositive CHECK (credit_limit <= 0),
  CONSTRAINT wallets_available_balance_within_credit CHECK (available_balance >= credit_limit),
  CONSTRAINT wallets_locked_balance_nonnegative CHECK (locked_balance >= 0),
  CONSTRAINT wallets_platform_owner CHECK (role <> 'platform' OR owner_id = 'PLATFORM_TRAVEL_CAR')
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT UNIQUE NOT NULL,
  customer_id TEXT NOT NULL,
  driver_id TEXT NOT NULL,
  total_amount BIGINT NOT NULL CHECK (total_amount >= 0),
  platform_fee_rate NUMERIC(5, 2) NOT NULL DEFAULT 15.00
    CHECK (platform_fee_rate BETWEEN 0 AND 100),
  payment_method TEXT NOT NULL
    CHECK (payment_method IN ('CASH', 'VIETQR', 'ZALOPAY', 'MOMO', 'CARD')),
  payment_status TEXT NOT NULL DEFAULT 'UNPAID'
    CHECK (payment_status IN ('UNPAID', 'PAID', 'REFUNDED')),
  trip_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (trip_status IN ('PENDING', 'ACCEPTED', 'ON_TRIP', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ledger_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES public.bookings(id),
  wallet_id UUID NOT NULL REFERENCES public.wallets(id),
  tx_type TEXT NOT NULL CHECK (tx_type IN (
    'TRIP_EARNING_ONLINE',
    'PLATFORM_FEE_CASH',
    'PLATFORM_FEE_ONLINE',
    'WITHDRAWAL',
    'TOPUP_VIETQR'
  )),
  amount BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'COMPLETED'
    CHECK (status IN ('LOCKED', 'COMPLETED', 'REVERSED')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ledger_booking_wallet_tx_unique
  ON public.ledger_transactions (booking_id, wallet_id, tx_type)
  WHERE booking_id IS NOT NULL;

ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS wallets_select_own ON public.wallets;
CREATE POLICY wallets_select_own
  ON public.wallets FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()::text));

DROP POLICY IF EXISTS bookings_select_participant ON public.bookings;
CREATE POLICY bookings_select_participant
  ON public.bookings FOR SELECT TO authenticated
  USING (
    customer_id = (SELECT auth.uid()::text)
    OR driver_id = (SELECT auth.uid()::text)
  );

DROP POLICY IF EXISTS ledger_select_own ON public.ledger_transactions;
CREATE POLICY ledger_select_own
  ON public.ledger_transactions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.wallets
      WHERE wallets.id = ledger_transactions.wallet_id
        AND wallets.owner_id = (SELECT auth.uid()::text)
    )
  );

GRANT SELECT ON public.wallets, public.bookings, public.ledger_transactions TO authenticated;
GRANT ALL ON public.wallets, public.bookings, public.ledger_transactions TO service_role;

CREATE OR REPLACE FUNCTION public.settle_booking_2party(p_booking_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_driver_wallet public.wallets%ROWTYPE;
  v_platform_wallet public.wallets%ROWTYPE;
  v_platform_fee BIGINT;
  v_driver_net BIGINT;
BEGIN
  SELECT *
  INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking % does not exist.', p_booking_id;
  END IF;
  IF v_booking.trip_status <> 'COMPLETED' THEN
    RAISE EXCEPTION 'Booking % must be COMPLETED before settlement.', v_booking.booking_code;
  END IF;
  IF v_booking.payment_method <> 'CASH' AND v_booking.payment_status <> 'PAID' THEN
    RAISE EXCEPTION 'Online payment for booking % has not been confirmed.', v_booking.booking_code;
  END IF;
  IF v_booking.payment_method = 'CASH' AND v_booking.payment_status = 'REFUNDED' THEN
    RAISE EXCEPTION 'Refunded booking % cannot be settled.', v_booking.booking_code;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.ledger_transactions
    WHERE booking_id = v_booking.id
      AND tx_type IN ('TRIP_EARNING_ONLINE', 'PLATFORM_FEE_CASH', 'PLATFORM_FEE_ONLINE')
  ) THEN
    RETURN;
  END IF;

  SELECT *
  INTO v_driver_wallet
  FROM public.wallets
  WHERE owner_id = v_booking.driver_id AND role = 'driver'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No driver wallet found for booking %.', v_booking.booking_code;
  END IF;

  SELECT *
  INTO v_platform_wallet
  FROM public.wallets
  WHERE owner_id = 'PLATFORM_TRAVEL_CAR' AND role = 'platform'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The Travel Car platform wallet has not been initialized.';
  END IF;

  v_platform_fee := ROUND(v_booking.total_amount * (v_booking.platform_fee_rate / 100.0));
  v_driver_net := v_booking.total_amount - v_platform_fee;

  IF v_booking.payment_method = 'CASH' THEN
    UPDATE public.wallets
    SET available_balance = available_balance - v_platform_fee,
        updated_at = NOW()
    WHERE id = v_driver_wallet.id
      AND available_balance - v_platform_fee >= credit_limit
    RETURNING * INTO v_driver_wallet;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Cash fee for booking % exceeds the driver wallet credit limit.', v_booking.booking_code;
    END IF;

    INSERT INTO public.ledger_transactions
      (booking_id, wallet_id, tx_type, amount, balance_after, status, note)
    VALUES (
      v_booking.id, v_driver_wallet.id, 'PLATFORM_FEE_CASH',
      -v_platform_fee, v_driver_wallet.available_balance, 'COMPLETED',
      'Cash trip platform fee ' || v_booking.booking_code
    );
  ELSE
    UPDATE public.wallets
    SET available_balance = available_balance + v_driver_net,
        updated_at = NOW()
    WHERE id = v_driver_wallet.id
    RETURNING * INTO v_driver_wallet;

    INSERT INTO public.ledger_transactions
      (booking_id, wallet_id, tx_type, amount, balance_after, status, note)
    VALUES (
      v_booking.id, v_driver_wallet.id, 'TRIP_EARNING_ONLINE',
      v_driver_net, v_driver_wallet.available_balance, 'COMPLETED',
      'Online trip earning net of platform fee ' || v_booking.booking_code
    );
  END IF;

  UPDATE public.wallets
  SET available_balance = available_balance + v_platform_fee,
      updated_at = NOW()
  WHERE id = v_platform_wallet.id
  RETURNING * INTO v_platform_wallet;

  INSERT INTO public.ledger_transactions
    (booking_id, wallet_id, tx_type, amount, balance_after, status, note)
  VALUES (
    v_booking.id,
    v_platform_wallet.id,
    CASE WHEN v_booking.payment_method = 'CASH' THEN 'PLATFORM_FEE_CASH' ELSE 'PLATFORM_FEE_ONLINE' END,
    v_platform_fee,
    v_platform_wallet.available_balance,
    'COMPLETED',
    'Platform fee for booking ' || v_booking.booking_code
  );

  IF v_booking.payment_method = 'CASH' THEN
    UPDATE public.bookings
    SET payment_status = 'PAID'
    WHERE id = v_booking.id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.settle_booking_on_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.trip_status = 'COMPLETED' AND OLD.trip_status IS DISTINCT FROM NEW.trip_status THEN
    PERFORM public.settle_booking_2party(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_settle_on_completion ON public.bookings;
CREATE TRIGGER bookings_settle_on_completion
  AFTER UPDATE OF trip_status ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.settle_booking_on_completion();

REVOKE ALL ON FUNCTION public.settle_booking_2party(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_booking_2party(UUID) TO service_role;
