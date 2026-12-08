import axios from "axios";
import 'dotenv/config'
/**
 * The file containing routes which can be consumed by the front end.
 */
const api = axios.create({
  //solved process is not defined issue by setting this baseURL to the correct URL
  //TODO: find a way to do this without hardcoding it.
  baseURL: `http://romantic-courage-production-374bf9d0.up.railway.app:8080`,
  timeout: 8000,
  // Send the express-session cookie with login and protected API requests.
  withCredentials: true,
});

export default api;
