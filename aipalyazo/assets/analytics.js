/* Visitor counting is done by Cloudflare Web Analytics: Cloudflare injects its
   cookie-free beacon (static.cloudflareinsights.com) at the edge, so no code
   is needed here and no consent banner is required. The page CSPs allow that
   one script and its endpoint (cloudflareinsights.com).
   aipTrack() stays as a no-op so existing calls keep working. */
window.aipTrack = window.aipTrack || function () {};
