-- Table: public.game_messages

-- DROP TABLE IF EXISTS public.game_messages;

CREATE TABLE IF NOT EXISTS public.game_messages
(
    id integer NOT NULL GENERATED ALWAYS AS IDENTITY ( CYCLE INCREMENT 1 START 0 MINVALUE 0 MAXVALUE 2147483647 CACHE 1 ),
    sender_id integer NOT NULL,
    game_id integer NOT NULL,
    date_sent date NOT NULL DEFAULT now(),
    content character varying(128) COLLATE pg_catalog."default" NOT NULL,
    CONSTRAINT "gameMessages_pkey" PRIMARY KEY (id),
    CONSTRAINT game_messages_game_id_fkey FOREIGN KEY (game_id)
        REFERENCES public.games (id) MATCH SIMPLE
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT game_messages_sender_id_fkey FOREIGN KEY (sender_id)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE CASCADE
        ON DELETE NO ACTION
)

TABLESPACE pg_default;

ALTER TABLE IF EXISTS public.game_messages
    OWNER to postgres;

ALTER TABLE IF EXISTS public.game_messages
    ALTER COLUMN id
    SET (pg_attver=30479248);

ALTER TABLE IF EXISTS public.game_messages
    ALTER COLUMN sender_id
    SET (pg_attver=30479248);

ALTER TABLE IF EXISTS public.game_messages
    ALTER COLUMN game_id
    SET (pg_attver=30479248);

ALTER TABLE IF EXISTS public.game_messages
    ALTER COLUMN date_sent
    SET (pg_attver=30479248);

ALTER TABLE IF EXISTS public.game_messages
    ALTER COLUMN content
    SET (pg_attver=30479248);