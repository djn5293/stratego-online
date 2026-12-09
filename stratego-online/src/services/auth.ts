import api from './api';

/** Authenticate a user and create the server-side session. */
export async function login(content: object) {
  // console.log("axios logging in")
  const response = await api.post('/login', content);
  return response.data;
}

/** Register a new player. */
export async function signUp(payload: object) {
  const response = await api.post('/signup', payload);
  await login(payload);
  return response.data;
}

/** Destroy the server-side session and clear the browser cookie. */
export async function logout(payload: object = {}) {
  const response = await api.post('/logout', payload);
  return response.data;
}

/** Get the public player list for invitation selection. */
export async function getPlayers() {
  const response = await api.get('/allPlayers');
  return response.data;
}

/** Get your username and id */
export async function getMe() {
  const response = await api.get('/me');
  return response.data;
}

export async function getPlayer(id: number) {
  // console.log("Sending request for player: ", id);
  const response = await api.get(`/getPlayer/${id}`);
  // console.log(`Data for player ${id}: `, response.data);
  return response.data;
}
