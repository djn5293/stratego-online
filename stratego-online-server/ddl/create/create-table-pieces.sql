-- Table: public.pieces

-- DROP TABLE IF EXISTS public.pieces;

CREATE TABLE IF NOT EXISTS public.pieces
(
    id integer NOT NULL GENERATED ALWAYS AS IDENTITY ( CYCLE INCREMENT 1 START 1 MINVALUE 0 MAXVALUE 2147483647 CACHE 1 ),
    game_id integer NOT NULL,
    allegiance integer NOT NULL,
    value integer NOT NULL,
    "posX" integer NOT NULL,
    "posY" integer NOT NULL,
    held boolean NOT NULL DEFAULT false,
    CONSTRAINT piece_id_pkey PRIMARY KEY (id),
    CONSTRAINT piece_allegiance_fkey FOREIGN KEY (allegiance)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE NO ACTION
        ON DELETE NO ACTION,
    CONSTRAINT piece_game_id_fkey FOREIGN KEY (game_id)
        REFERENCES public.games (id) MATCH SIMPLE
        ON UPDATE CASCADE
        ON DELETE CASCADE
)

TABLESPACE pg_default;

ALTER TABLE public.pieces
    ADD COLUMN IF NOT EXISTS held boolean NOT NULL DEFAULT false;

ALTER TABLE IF EXISTS public.pieces
    OWNER to postgres;

ALTER TABLE IF EXISTS public.pieces
    ALTER COLUMN id
    SET (pg_attver=29797824);

ALTER TABLE IF EXISTS public.pieces
    ALTER COLUMN game_id
    SET (pg_attver=29797824);

ALTER TABLE IF EXISTS public.pieces
    ALTER COLUMN allegiance
    SET (pg_attver=29797824);

ALTER TABLE IF EXISTS public.pieces
    ALTER COLUMN value
    SET (pg_attver=31031592);

ALTER TABLE IF EXISTS public.pieces
    ALTER COLUMN "posX"
    SET (pg_attver=31195416);

ALTER TABLE IF EXISTS public.pieces
    ALTER COLUMN "posY"
    SET (pg_attver=31272752);