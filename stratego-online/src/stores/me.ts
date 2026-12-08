import { ref, computed } from "vue";
import { defineStore } from "pinia";
import { getMe, login } from "@/services/auth";
import { connectChat, disconnectChat } from "@/services/chat";

/** Public player data returned by the authentication API. */
export interface PublicPlayer {
  id: number;
  username: string;
}

export const useMeStore = defineStore("me", {
  state: () => ({
    // The logged-in user, or null when no valid server session exists.
    me: null as PublicPlayer | null,
    // Prevents route guards from deciding before /me has been checked.
    sessionChecked: false,
  }),

  getters: {
    // Single source of truth for whether navigation should be allowed.
    isLoggedIn: (state): boolean => state.me !== null,
  },

  actions: {
    /** Refresh the store from the server-side express-session. */
    async update(): Promise<PublicPlayer | null> {
      try {
        const response = await getMe();
        this.me = response.user ?? null;
        if (this.me) connectChat();
        else disconnectChat();
        return this.me;
      } finally {
        this.sessionChecked = true;
      }
    },

    /** Set the local user immediately after a successful login response. */
    setUser(user: PublicPlayer | null): void {
      this.me = user;
      this.sessionChecked = true;
      if (user) connectChat();
      else disconnectChat();
    },

    /** Optional store convenience method for login flows. */
    async login(username: string, password: string): Promise<{ user: PublicPlayer }> {
      return login({ username, password });
    },

    /** Clear local authentication state after logout. */
    clear(): void {
      this.me = null;
      this.sessionChecked = true;
      disconnectChat();
    },
  },
});
