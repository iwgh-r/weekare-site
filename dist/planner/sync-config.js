// Set the public HTTPS origin before packaging if the sync service has a separate domain.
// Web planners otherwise use their own origin. Installed apps use the official site.
const WEEKARE_SYNC_ORIGIN = '';
const WEEKARE_SITE_ORIGIN = 'https://weekare-planner.aykoyaya.chatgpt.site';
