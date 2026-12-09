import bcrypt from "bcryptjs";
import sanitizeString from "./sanitizer.ts";
import { pool } from "../index.ts";

interface PlayerRow {
  id: number;
  uname: string;
  pwd: string;
}

interface PublicPlayer {
  id: number;
  username: string;
}

/** Hash a password using bcrypt before it is stored. */
async function hashPassword(rawPassword: string): Promise<string> {
  return bcrypt.hash(rawPassword, 12);
}

/**
 * Register a new user.
 * @throws PostgreSQL error 23505 when the username is already in use.
 */
export async function signUp(username: string, rawPassword: string): Promise<PublicPlayer | null> {
  const cleanUsername = sanitizeString(username);
  const passwordHash = await hashPassword(sanitizeString(rawPassword));

  const result = await pool.query<PlayerRow>(
    `INSERT INTO "players" ("uname", "pwd")
     VALUES ($1, $2)
     RETURNING "id", "uname"`,
    [cleanUsername, passwordHash],
  );

  const player = result.rows[0];
  if (!player) throw new Error("Unable to create player.");

  // return login(username, rawPassword); //log in after signing up.

  return { id: player.id, username: player.uname };
}//signup

/** Authenticate a user and return only public player data when successful. */
export async function login(username: string, rawPassword: string): Promise<PublicPlayer | null> {
  const cleanUsername = sanitizeString(username);
  const cleanHashword = await hashPassword(sanitizeString(rawPassword))

  const result = await pool.query<PlayerRow>(
    `SELECT "id", "uname", "pwd"
     FROM "players"
     WHERE LOWER("uname") = LOWER($1)`,
    [cleanUsername],
  );

  const player = result.rows[0];
  if (!player) return null;

  const passwordMatches = await bcrypt.compare(sanitizeString(rawPassword), player.pwd);
  if (!passwordMatches) return null;

  return { id: player.id, username: player.uname };
}//login

/** Minimal session contract needed by the auth business operation. */
export interface LogoutSession {
  destroy(callback: (error?: Error) => void): void;
}

/**
 * End the authenticated session on the server.
 * The service layer is responsible for clearing the corresponding browser cookie.
 * @param session - the session to be logged out of
 */
export async function logout(session: LogoutSession): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    // Destroying the server-side session makes its session ID unusable.
    session.destroy((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}//logout

export async function getPlayers(): Promise<PublicPlayer[]> {
  const result = await pool.query<PlayerRow>( //get a list of all players
    `SELECT "id", "uname"
    FROM "players"
    ORDER BY "uname"`
  );

  //convert from PlayerRow to PublicPlayer
  const converted = result.rows.map((elem) => {return {id: elem.id, username: elem.uname}})

  return Promise.all(converted);
}//getPlayers

/**
 * Get the username and id of a specified player
 * @param id - id of the player
 * @returns 
 */
export async function getPlayer(id:number): Promise<PublicPlayer | null> {
  const result = await pool.query<PlayerRow>(
    `SELECT "id", "uname"
    FROM "players"
    WHERE "id" = $1`,
    [id]
  );

  const playerRow = result.rows[0];

  if(!playerRow){
    return null;
  }



  return {id: playerRow.id, username: playerRow.uname};
}//getPlayer