import { Injectable, inject, signal, computed } from '@angular/core';
import {
  Auth,
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
  updateProfile,
  onAuthStateChanged,
  signOut,
} from '@angular/fire/auth';
import { AnalyticsService } from './analytics.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private analyticsService = inject(AnalyticsService);

  currentUser = signal<User | null>(null);
  isLoggedIn = computed(() => this.currentUser() !== null);
  displayName = computed(() => this.currentUser()?.displayName ?? 'Anonymous');
  uid = computed(() => this.currentUser()?.uid ?? null);

  constructor(private auth: Auth) {
    onAuthStateChanged(this.auth, (user) => {
      this.currentUser.set(user);
      this.analyticsService.setUser(user?.uid ?? null);
    });
  }

  async signInWithGoogle(): Promise<void> {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(this.auth, provider);
    this.analyticsService.trackSignIn('google');
  }

  async signInAsAnonymous(displayName: string): Promise<void> {
    const credential = await signInAnonymously(this.auth);
    await updateProfile(credential.user, { displayName });
    this.currentUser.set({ ...credential.user } as User);
    this.analyticsService.trackSignIn('anonymous');
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
  }
}
