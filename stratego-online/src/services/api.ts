import axios from "axios";
/**
 * The file containing routes which can be consumed by the front end.
 */
// Vite inlines VITE_* variables at build time; process.env does not exist in the browser.
const api = axios.create({
  // baseURL: import.meta.env.VITE_BACKEND_HOST,
  baseURL: '/api/',
  timeout: 8000,
  // Send the express-session cookie with login and protected API requests.
  withCredentials: true,
});

export default api;
