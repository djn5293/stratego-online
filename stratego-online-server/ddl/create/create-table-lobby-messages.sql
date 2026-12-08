-- Table: public.lobby_messages

-- DROP TABLE IF EXISTS public.lobby_messages;

CREATE TABLE IF NOT EXISTS public.lobby_messages
(
    id integer NOT NULL GENERATED ALWAYS AS IDENTITY ( CYCLE INCREMENT 1 START 0 MINVALUE 0 MAXVALUE 2147483647 CACHE 1 ),
    sender_id integer NOT NULL,
    content character varying(128) COLLATE pg_catalog."default" NOT NULL,
    sent date NOT NULL DEFAULT now(),
    CONSTRAINT "lobbyMessages_pkey" PRIMARY KEY (id),
    CONSTRAINT "lobbyMessages_sender_id_fkey" FOREIGN KEY (sender_id)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE NO ACTION
        ON DELETE NO ACTION
)

TABLESPACE pg_default;

ALTER TABLE IF EXISTS public.lobby_messages
    OWNER to postgres;

ALTER TABLE IF EXISTS public.lobby_messages
    ALTER COLUMN id
    SET (pg_attver=30245328);

ALTER TABLE IF EXISTS public.lobby_messages
    ALTER COLUMN sender_id
    SET (pg_attver=30245328);

ALTER TABLE IF EXISTS public.lobby_messages
    ALTER COLUMN content
    SET (pg_attver=30245328);

ALTER TABLE IF EXISTS public.lobby_messages
    ALTER COLUMN sent
    SET (pg_attver=30245328);

COMMENT ON CONSTRAINT "lobbyMessages_sender_id_fkey" ON public.lobby_messages
    IS 'ID of the player who sent the message.';