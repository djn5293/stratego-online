-- Table: public.direct_messages

-- DROP TABLE IF EXISTS public.direct_messages;

CREATE TABLE IF NOT EXISTS public.direct_messages
(
    id integer NOT NULL GENERATED ALWAYS AS IDENTITY ( CYCLE INCREMENT 1 START 0 MINVALUE 0 MAXVALUE 2147483647 CACHE 1 ),
    sender_id integer NOT NULL,
    recipient_id integer NOT NULL,
    date_sent date NOT NULL DEFAULT now(),
    content character varying(128) COLLATE pg_catalog."default" NOT NULL,
    CONSTRAINT direct_messages_pkey PRIMARY KEY (id),
    CONSTRAINT direct_message_recipient_id_fkey FOREIGN KEY (recipient_id)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE CASCADE
        ON DELETE NO ACTION,
    CONSTRAINT direct_message_sender_id_fkey FOREIGN KEY (sender_id)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE CASCADE
        ON DELETE NO ACTION
)

TABLESPACE pg_default;

ALTER TABLE IF EXISTS public.direct_messages
    OWNER to postgres;

ALTER TABLE IF EXISTS public.direct_messages
    ALTER COLUMN id
    SET (pg_attver=30679168);

ALTER TABLE IF EXISTS public.direct_messages
    ALTER COLUMN sender_id
    SET (pg_attver=30679168);

ALTER TABLE IF EXISTS public.direct_messages
    ALTER COLUMN recipient_id
    SET (pg_attver=30679168);

ALTER TABLE IF EXISTS public.direct_messages
    ALTER COLUMN date_sent
    SET (pg_attver=30679168);

ALTER TABLE IF EXISTS public.direct_messages
    ALTER COLUMN content
    SET (pg_attver=30679168);