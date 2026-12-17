// Pages the setup helper lives on: the signed-in dashboard, never overlays,
// login or the home page. Its own tiny module so App.js can check a route
// without pulling the helper (or its step text) into the main bundle.
export function isHelperRoute(pathname: string): boolean {
  if (pathname === '/dashboard' || pathname === '/teams' || pathname === '/displayhud' || pathname === '/designer') return true;
  return /^\/tournaments\/[^/]+\/rounds(\/[^/]+\/matches(\/[^/]+)?)?\/?$/.test(pathname);
}
