import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  APP_INITIALIZER,
} from '@angular/core';
import { provideRouter, withNavigationErrorHandler } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideAuth, getAuth, connectAuthEmulator, Auth } from '@angular/fire/auth';
import { provideAnalytics, getAnalytics, ScreenTrackingService } from '@angular/fire/analytics';
import {
  provideFirestore,
  getFirestore,
  connectFirestoreEmulator,
  Firestore,
} from '@angular/fire/firestore';

import { routes } from './app.routes';
import { reloadOnStaleChunk } from './core/chunk-reload';
import { environment } from '../environments/environment';

function connectEmulators(auth: Auth, firestore: Firestore) {
  return () => {
    if (environment.useEmulators) {
      connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
      connectFirestoreEmulator(firestore, 'localhost', 8080);
    }
  };
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withNavigationErrorHandler(reloadOnStaleChunk)),
    provideAnimationsAsync(),
    provideFirebaseApp(() => initializeApp(environment.firebase)),
    provideAuth(() => getAuth()),
    provideFirestore(() => getFirestore()),
    provideAnalytics(() => getAnalytics()),
    ScreenTrackingService,
    {
      provide: APP_INITIALIZER,
      useFactory: connectEmulators,
      deps: [Auth, Firestore],
      multi: true,
    },
  ],
};
