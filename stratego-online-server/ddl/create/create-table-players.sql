-- Table: public.players

-- DROP TABLE IF EXISTS public.players;

CREATE TABLE IF NOT EXISTS public.players
(
    id integer NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 0 MINVALUE 0 MAXVALUE 2147483647 CACHE 1 ),
    uname character varying(32) COLLATE pg_catalog."default" NOT NULL,
    pwd character varying COLLATE pg_catalog."default" NOT NULL,
    CONSTRAINT player_id_primary PRIMARY KEY (id),
    CONSTRAINT player_uname_unique UNIQUE (uname)
)

TABLESPACE pg_default;

ALTER TABLE IF EXISTS public.players
    OWNER to postgres;

ALTER TABLE IF EXISTS public.players
    ALTER COLUMN id
    SET (pg_attver=29375320);

ALTER TABLE IF EXISTS public.players
    ALTER COLUMN uname
    SET (pg_attver=29375320);

ALTER TABLE IF EXISTS public.players
    ALTER COLUMN pwd
    SET (pg_attver=29375320);

COMMENT ON CONSTRAINT player_uname_unique ON public.players
    IS 'Every username must be unique.';