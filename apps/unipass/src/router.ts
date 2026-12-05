import { createRouter } from '@tanstack/react-router';
import {
  rootRoute,
  PendingScreen,
  NotFoundScreen,
  ErrorScreen,
} from './routes/__root';
import { indexRoute } from './routes/index';
import { authRoute } from './routes/auth';
import { dashboardRoute } from './routes/dashboard';
import { detailsRoute } from './routes/details';
import { homeRoute } from './routes/home';
import { profileRoute } from './routes/profile';
import { settingsRoute } from './routes/settings';
import { termsRoute } from './routes/info-pages/terms';
import { authenticatedRoute } from './routes/_authenticated';
import { privacyRoute } from './routes/info-pages/privacy';
import { aboutRoute } from './routes/info-pages/about';
import { contactRoute } from './routes/info-pages/contact';
import { helpRoute } from './routes/help';
import { mfaRoute } from './routes/mfa';
import { oauthConsentRoute } from './routes/oauth-consent';

const routeTree = rootRoute.addChildren([
  indexRoute,
  authRoute,
  termsRoute,
  privacyRoute,
  aboutRoute,
  contactRoute,
  authenticatedRoute.addChildren([
    dashboardRoute,
    helpRoute,
    homeRoute,
    detailsRoute,
    settingsRoute,
    profileRoute,
    mfaRoute,
    oauthConsentRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
  defaultPendingComponent: PendingScreen,
  defaultNotFoundComponent: NotFoundScreen,
  defaultErrorComponent: ErrorScreen,
});
