// import {app, pool} from ".."
import { error } from "node:console";
import { getPlayer, getPlayers, login, logout, signUp } from "../business/auth.ts";
import express from "express";

const authRouter = express.Router();

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

/**
 * Authenticate that a user is logged in.
 * @param req 
 * @param res 
 * @returns 
 */
export function authenticatePlayer(req: express.Request, res: express.Response): number | undefined {
  const playerId = req.session.playerId;
  if (playerId === undefined) {
    res.status(401).json({ error: "Not authenticated." });
    return undefined;
  }
  return playerId;
} //authenticatePlayer

/**
 * Begins a session with the user's login credentials
 * @param req 
 * @param playerId 
 * @returns 
 */
function startSession(req: express.Request, playerId: number): Promise<void> {
  console.log("Beginning session...");
  return new Promise((resolveSession, rejectSession) => {
    req.session.regenerate((error) => {
      if (error) {
        rejectSession(error);
        return;
      }

      req.session.playerId = playerId;
      req.session.save((saveError) => {
        if (saveError) rejectSession(saveError);
        else resolveSession();
      });
    });
  });
}//startSession

// Sign up
authRouter.post("/signup", async (req, res, next) => {
  try {
    const player = await signUp(req.body.username, req.body.password);
    if(player){
      const outcome = await login(player.username, req.body.password);
      return res.status(201).json({ user: outcome });
    } else {
      throw new Error("Could not create a new account")
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: "Username is already taken." });
    }
    return next(error);
  }
}); // post /signup

// Login
authRouter.post("/login", async (req, res, next) => {
  console.log("Login has reached service layer.");
  try {
    const player = await login(req.body.username, req.body.password);

    if (!player) {
      return res.status(401).json({ error: "Invalid username or password." });
    }

    console.log("attempting to log in")

    await startSession(req, player.id);
    return res.status(200).json({ user: player });
  } catch (error) {
    return next(error);
  }
});// post /login

// End the server-side login session and remove its cookie from the client.
authRouter.post("/logout", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined){
    return;
  }
  try {
    // Destroy the session first so the client is not told logout succeeded on failure.
    await logout(req.session);

    // Match the cookie settings used by the session middleware in index.ts.
    res.clearCookie("connect.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });

    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});//post /logout

//get a list of all players
authRouter.get("/allPlayers", async (req, res, next) => {
  try {
    const players = await getPlayers();

    return res.status(200).json({players});
  } catch (err){
    return next(err);
  }
}); //post /allPlayers

/**
 * 
 */
authRouter.get("/getPlayer/:id", async (req, res, next) => {
  // const playerId = await req.body.playerId;
  // console.log("Getting Player...")
  const playerId = parseInt(req.params.id);
  // console.log("Getting info for player: ", playerId);
  try {
    if(!Number.isNaN(playerId)){
      //if a playerId exists in the session, try to get a user tied to the ID 
      const me = await getPlayer(playerId);
      
      if(!me){
        return res.status(400).json({error: `Player ID could not be found`})
      } else {
        return res.status(200).json({user: me});
      }
    } else {
      //if a playerId is not in the session, just return null for the user.
      return res.status(200).json({user: null});
    }
  } catch (err) {
    return next(err);
  }
});

authRouter.get("/me", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined){
    return;
  }

  try {
    if(playerId !== undefined){
      //if a playerId exists in the session, try to get a user tied to the ID 
      const me = await getPlayer(playerId);
      
      if(!me){
        return res.status(400).json({error: `Player ID could not be found`})
      } else {
        return res.status(200).json({user: me});
      }
    } else {
      //if a playerId is not in the session, just return null for the user.
      return res.status(200).json({user: null});
    }
  } catch (err) {
    return next(err);
  }
});

//get whether or not the player is logged in.
authRouter.get("/isLoggedIn", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined){
    return;
  }
  try{
    //theoretically null or undefined if not logged in, and the id if logged in.
    return res.status(200).json({playerId});
  }catch(err){
    return next(err);
  }
})// get /isLoggedIn

export default authRouter;