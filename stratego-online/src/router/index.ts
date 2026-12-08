import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import LoginView from '@/views/login/LoginView.vue'
import SignUpView from '@/views/login/SignUpView.vue'
import GameView from '@/views/game/GameView.vue'
import InviteListView from '@/views/invites/InviteListView.vue'
import InvitePlayerView from '@/views/invites/InvitePlayerView.vue'
import LogoutView from '@/views/login/LogoutView.vue'
import { useMeStore } from '@/stores/me'
import GamesListView from '@/views/game/GamesListView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
      meta: { requiresAuth: true },
    },
    {
      path: '/about',
      name: 'about',
      // route level code-splitting
      // this generates a separate chunk (About.[hash].js) for this route
      // which is lazy-loaded when the route is visited.
      component: () => import('../views/AboutView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { requiresGuest: true },
    },
    {
      path: '/signup',
      name: 'signup',
      component: SignUpView,
      meta: { requiresGuest: true },
    },
    {
      path: '/logout',
      name: 'logout',
      component: LogoutView,
      meta: { requiresAuth: true },
    },
    {
      path: '/game',
      name: 'games',
      component: GamesListView,
      meta: {requiresAuth: true}
    },
    {
      path: '/game/:id',
      name: 'game',
      component: GameView,
      meta: { requiresAuth: true },
    },
    {
      path: '/invites',
      name: 'invites',
      component: InviteListView,
      meta: { requiresAuth: true },
    },
    {
      path: '/invites/send',
      name: 'challenge',
      component: InvitePlayerView,
      meta: { requiresAuth: true },
    }
  ],
})

// Check /me once per full router lifecycle, then reuse the Pinia session state.
router.beforeEach(async (to) => {
  const meStore = useMeStore();

  if (!meStore.sessionChecked) {
    try {
      await meStore.update();
    } catch {
      // The guard treats session lookup failure as unauthenticated.
      meStore.clear();
    }
  }

  if (to.meta.requiresAuth && !meStore.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (to.meta.requiresGuest && meStore.isLoggedIn) {
    return { name: 'invites' };
  }

  return true;
});

export default router
