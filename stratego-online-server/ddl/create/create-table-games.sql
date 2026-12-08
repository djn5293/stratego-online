-- Table: public.games

-- DROP TABLE IF EXISTS public.games;

CREATE TABLE IF NOT EXISTS public.games
(
    id integer NOT NULL GENERATED ALWAYS AS IDENTITY ( CYCLE INCREMENT 1 START 0 MINVALUE 0 MAXVALUE 2147483647 CACHE 1 ),
    p1_id integer NOT NULL,
    p2_id integer NOT NULL,
    creation_date date NOT NULL DEFAULT now(),
    gameover date,
    p1_turn boolean NOT NULL DEFAULT true,
    p1_ready boolean NOT NULL DEFAULT false,
    p2_ready boolean NOT NULL DEFAULT false,
    victor integer,
    victory_condition character varying(16) STORAGE PLAIN COLLATE pg_catalog."default",
    CONSTRAINT games_pkey PRIMARY KEY (id),
    CONSTRAINT p1_id_fkey FOREIGN KEY (p1_id)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE NO ACTION
        ON DELETE NO ACTION,
    CONSTRAINT p2_id_fkey FOREIGN KEY (p2_id)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE NO ACTION
        ON DELETE NO ACTION
)

TABLESPACE pg_default;

ALTER TABLE IF EXISTS public.games
    OWNER to postgres;

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN id
    SET (pg_attver=29602192);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN p1_id
    SET (pg_attver=29602192);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN p2_id
    SET (pg_attver=29602192);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN creation_date
    SET (pg_attver=29602192);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN gameover
    SET (pg_attver=29602192);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN p1_turn
    SET (pg_attver=29602192);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN p1_ready
    SET (pg_attver=31300520);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN p2_ready
    SET (pg_attver=31397088);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN victor
    SET (pg_attver=32465336);

ALTER TABLE IF EXISTS public.games
    ALTER COLUMN victory_condition
    SET (pg_attver=32486464);