import type { Tour, TourAccess } from '@/src/features/guided-tour/model/tour.types';
import type { AppUser } from '@/src/types/user';

export const buildUser = (changes: Partial<AppUser> = {}): AppUser => ({
  uid: 'user-1',
  email: 'persona@example.com',
  displayName: 'Persona De Prueba',
  role: 'user',
  status: 'active',
  isActive: true,
  congregationId: 'cong-1',
  ...changes,
}) as AppUser;

export const buildAccess = (changes: Partial<AppUser> = {}): TourAccess => ({
  user: buildUser(changes), platform: 'web',
});

export const buildTour = (changes: Partial<Tour> = {}): Tour => ({
  id: 'intro',
  version: 1,
  text: 'intro',
  icon: 'home-outline',
  audience: 'general',
  isAvailable: () => true,
  steps: [
    { id: 'a', text: 'home', route: '/', target: 'home.greeting' },
    { id: 'b', text: 'menu', route: '/', target: 'nav.menu' },
    { id: 'c', text: 'learningCenter', route: '/profile', target: 'profile.learning' },
  ],
  ...changes,
});
