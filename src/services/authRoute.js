// Which part of the app a user sees: 'auth' (Landing/Login), 'onboarding' or 'app'.
// Guests (anonymous users) go straight to the app (C2); onboarding is for Google accounts.
export function routeFor(user, onboardingDone) {
  if (!user) return 'auth';
  if (user.isAnonymous) return 'app';
  return onboardingDone ? 'app' : 'onboarding';
}
