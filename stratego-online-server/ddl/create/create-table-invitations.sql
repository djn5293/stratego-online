-- Table: public.invitations

-- DROP TABLE IF EXISTS public.invitations;

CREATE TABLE IF NOT EXISTS public.invitations
(
    id integer NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 0 MINVALUE 0 MAXVALUE 2147483647 CACHE 1 ),
    sender_id integer NOT NULL,
    recipient_id integer NOT NULL,
    creation_date date NOT NULL DEFAULT now(),
    expiration_date date NOT NULL,
    accepted boolean,
    CONSTRAINT invitations_pkey PRIMARY KEY (id),
    CONSTRAINT invitation_recipient_id_fkey FOREIGN KEY (recipient_id)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT invitation_sender_id_fkey FOREIGN KEY (sender_id)
        REFERENCES public.players (id) MATCH SIMPLE
        ON UPDATE CASCADE
        ON DELETE CASCADE
)

TABLESPACE pg_default;

ALTER TABLE IF EXISTS public.invitations
    OWNER to postgres;

COMMENT ON TABLE public.invitations
    IS 'The table for all player invitations.';

ALTER TABLE IF EXISTS public.invitations
    ALTER COLUMN id
    SET (pg_attver=30008216);

ALTER TABLE IF EXISTS public.invitations
    ALTER COLUMN sender_id
    SET (pg_attver=30008216);

ALTER TABLE IF EXISTS public.invitations
    ALTER COLUMN recipient_id
    SET (pg_attver=30008216);

ALTER TABLE IF EXISTS public.invitations
    ALTER COLUMN creation_date
    SET (pg_attver=30008216);

ALTER TABLE IF EXISTS public.invitations
    ALTER COLUMN expiration_date
    SET (pg_attver=30008216);

ALTER TABLE IF EXISTS public.invitations
    ALTER COLUMN accepted
    SET (pg_attver=30008216);

COMMENT ON CONSTRAINT invitation_recipient_id_fkey ON public.invitations
    IS 'ID of the recipient player.';
COMMENT ON CONSTRAINT invitation_sender_id_fkey ON public.invitations
    IS 'ID of the player who sent the invitation.';