-- EXEC-BROKER-PNL P1 rehearsal: Feature 05 as DATABASE_SCHEMA.md describes it on dev (columns, checks, primary key,
-- trade_date index), and the event table columns the publisher's basis reads. The other tables come from
-- verification/sector_analysis/db/rehearsal/dev_ddl.sql (read from dev on 2026-11-26).
CREATE TABLE public."Feature_05_Foreign_Domestic_Broker_Detail" (
    trade_date date NOT NULL,
    ticker text NOT NULL,
    broker text NOT NULL,
    market_board text NOT NULL,
    investor_type text NOT NULL,
    buy_value numeric NOT NULL,
    sell_value numeric NOT NULL,
    net_value numeric NOT NULL,
    buy_lots numeric NOT NULL,
    sell_lots numeric NOT NULL,
    net_lots numeric NOT NULL,
    buy_freq bigint,
    sell_freq bigint,
    source_balance_gap boolean NOT NULL DEFAULT false,
    calculated_at timestamp with time zone NOT NULL DEFAULT statement_timestamp(),
    CONSTRAINT feature_05_foreign_domestic_broker_detail_pkey PRIMARY KEY (ticker, trade_date, broker, investor_type, market_board),
    CONSTRAINT feature_05_foreign_domestic_broker_detail_buy_lots_check CHECK (buy_lots >= 0::numeric),
    CONSTRAINT feature_05_foreign_domestic_broker_detail_buy_value_check CHECK (buy_value >= 0::numeric),
    CONSTRAINT feature_05_foreign_domestic_broker_detail_investor_type_check CHECK (investor_type = ANY (ARRAY['Foreign'::text, 'Domestic'::text])),
    CONSTRAINT feature_05_foreign_domestic_broker_detail_market_board_check CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text])),
    CONSTRAINT feature_05_foreign_domestic_broker_detail_sell_lots_check CHECK (sell_lots >= 0::numeric),
    CONSTRAINT feature_05_foreign_domestic_broker_detail_sell_value_check CHECK (sell_value >= 0::numeric),
    CONSTRAINT feature_05_net_lots_check CHECK (net_lots = (buy_lots - sell_lots)),
    CONSTRAINT feature_05_net_value_check CHECK (net_value = (buy_value - sell_value))
);
CREATE INDEX "Feature_05_Foreign_Domestic_Broker_Detail_trade_date_idx" ON public."Feature_05_Foreign_Domestic_Broker_Detail" USING btree (trade_date);
CREATE TABLE public."Monitoring_Stockbit_Update" (
    run_id text PRIMARY KEY,
    mode text NOT NULL,
    status text NOT NULL,
    started_at timestamp with time zone,
    finished_at timestamp with time zone,
    features jsonb,
    events jsonb
);
