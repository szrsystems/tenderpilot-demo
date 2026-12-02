// =========================================================================
// Pályázati Értesítő — Supabase client (browser, public)
// =========================================================================
// The anon key embedded here is SAFE to publish. RLS policies on the
// database enforce per-row access. NEVER paste the service_role key here.
// =========================================================================

const SUPABASE_URL = 'https://kacnvchwfwvpkkyhyupb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImthY252Y2h3Znd2cGtreWh5dXBiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1NzQwNDEsImV4cCI6MjA5NjE1MDA0MX0.ajkwWvyPP-ENAnOXmokvBQ-1PP0So-qoZg4DJmsPob0';

// supabase-js is served from this site (lib/vendor/, the official npm build of
// @supabase/supabase-js 2.45.0) instead of a CDN: no third party sees the
// visitor's IP and a CDN change can no longer break sign-in (audit M1).
const GP_SELF = (document.currentScript && document.currentScript.src) || location.href;
const GP_LOAD_TIMEOUT_MS = 8000;
async function ensureSupabase() {
    if (window.supabase) return window.supabase;
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = new URL('vendor/supabase-js-2.45.0.js', GP_SELF).href;
        const timer = setTimeout(() => reject(new Error('Supabase SDK timeout')), GP_LOAD_TIMEOUT_MS);
        s.onload = () => { clearTimeout(timer); window.supabase ? resolve(window.supabase) : reject(new Error('Supabase SDK missing')); };
        s.onerror = () => { clearTimeout(timer); reject(new Error('Failed to load Supabase SDK')); };
        document.head.appendChild(s);
    });
}

// If the sign-in library cannot start, say so instead of leaving a button on
// "Belépés…" for ever: re-enable busy buttons and show one plain message.
function gpShowUnavailable() {
    try {
        document.querySelectorAll('button[disabled]').forEach((b) => {
            b.disabled = false;
            if (/…$/.test(b.textContent)) b.textContent = b.getAttribute('data-label') || b.textContent.replace(/…$/, '');
        });
        if (document.getElementById('gp-unavailable')) return;
        const n = document.createElement('p');
        n.id = 'gp-unavailable'; n.className = 'notice warn'; n.setAttribute('role', 'alert');
        n.textContent = 'A belépés most nem érhető el. Frissítse az oldalt, vagy próbálja meg később.';
        const main = document.querySelector('main') || document.body;
        main.insertBefore(n, main.firstChild);
    } catch (e) {}
}

// Sign-out guard — if the URL has ?signed_out=1, NUKE every possible auth
// storage key BEFORE the Supabase SDK initialises. Without this, an in-flight
// auto-refresh on another tab can write the session back into localStorage and
// the bounce-out logic on login.html/signup.html would re-log the user in.
function gpForceClearAuthStorage() {
    try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k) continue;
            if (k === 'grantpilot-auth' ||
                k.startsWith('grantpilot-auth.') ||
                k.startsWith('sb-') ||
                k.includes('-auth-token') ||
                k.startsWith('gp_migrated_')) {
                keys.push(k);
            }
        }
        keys.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
        sessionStorage.removeItem('gp_auth_token');
        sessionStorage.removeItem('gp_user_email');
        sessionStorage.removeItem('gp_auth_time');
    } catch (e) { console.warn('[gp] force clear failed', e); }
}

const _signedOutFlag = (new URLSearchParams(location.search)).get('signed_out') === '1';
if (_signedOutFlag) {
    gpForceClearAuthStorage();
    // Strip the query param so a refresh doesn't keep triggering this guard.
    try { if (history && history.replaceState) history.replaceState(null, '', location.pathname); } catch (e) {}
}

// Initialise the client and expose helpers on window.gp.
(async function init() {
    let supa;
    try { supa = await ensureSupabase(); }
    catch (e) { window.gpUnavailable = true; window.dispatchEvent(new CustomEvent('gp-failed')); gpShowUnavailable(); document.addEventListener('click', (ev) => { if (ev.target.closest && ev.target.closest('button')) setTimeout(gpShowUnavailable, 50); }, true); return; }
    const client = supa.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            // If we just signed out, DON'T let the SDK read an OAuth fragment
            // (#access_token=...) and re-create a session.
            detectSessionInUrl: !_signedOutFlag,
            storage: window.localStorage,
            storageKey: 'grantpilot-auth'
        }
    });

    // Belt-and-suspenders: if signed_out, also call SDK signOut after init so
    // any in-memory state is cleared and onAuthStateChange fires.
    if (_signedOutFlag) {
        try { await client.auth.signOut({ scope: 'local' }); } catch (e) {}
    }

    // Helper: get tier of current user. Returns 'anonymous' | 'pro'.
    // Pályázati Értesítő is fully free: every signed-in user has full ('pro') access.
    // (The old paid 'basic' vs 'pro' split + Paddle billing was removed.)
    async function getTier() {
        const { data: { user } } = await client.auth.getUser();
        if (!user) return 'anonymous';
        return 'pro';
    }

    // Helper: get the full user-with-tier row.
    async function getUserProfile(known) {
        const user = known || (await client.auth.getUser()).data.user;
        if (!user) return null;
        const { data } = await client
            .from('user_with_tier')
            .select('*')
            .eq('id', user.id)
            .single();
        return data;
    }

    // Only same-site relative paths may be used as a redirect target
    // ("portal.html", "../index.html?x=1"). Anything with a scheme, a
    // protocol-relative "//host" or a backslash falls back to the default.
    function localPath(p, fallback) {
        if (typeof p !== 'string' || !p || p.length > 300) return fallback;
        if (/^[a-z][a-z0-9+.-]*:/i.test(p) || p.indexOf('//') === 0 || /[\\\s]/.test(p)) return fallback;
        return p;
    }

    // Helper: sign out and redirect to landing.
    async function signOut(redirectTo) {
        await client.auth.signOut();
        // Also clear any legacy demo session tokens
        try {
            sessionStorage.removeItem('gp_auth_token');
            sessionStorage.removeItem('gp_user_email');
            sessionStorage.removeItem('gp_auth_time');
        } catch (e) {}
        window.location.replace(localPath(redirectTo, 'index.html'));
    }

    // Helper: check if the authenticated user's profile is flagged as deleted
    // OR their email appears in the persistent deleted_emails ban list (which
    // survives cascade deletes when a Google OAuth user re-creates an account).
    async function checkDeletedAccount(known) {
        const user = known || (await client.auth.getUser()).data.user;
        if (!user) return { deleted: false };
        // Primary check: the persistent deleted_emails table. This catches
        // OAuth re-signups that create fresh profiles with the old email.
        // Server-side check via RPC: the table now stores only sha256 hashes,
        // so an .eq('email', …) lookup can never match.
        try {
            const { data: blocked, error: rpcErr } = await client.rpc('is_email_deleted');
            if (!rpcErr && blocked === true) return { deleted: true, reason: 'deleted_emails' };
        } catch (e) { /* RPC not deployed yet — fall through to the sentinel */ }
        // Secondary check: profile sentinel (works for password accounts where
        // the cascade delete didn't run because the auth.users row is still there).
        const { data, error } = await client
            .from('profiles')
            .select('display_name, email')
            .eq('id', user.id)
            .single();
        if (error || !data) return { deleted: false };
        const isDeleted =
            data.display_name === '__DELETED__' ||
            (typeof data.email === 'string' && data.email.startsWith('deleted-'));
        return { deleted: isDeleted };
    }

    // Helper: require auth — redirect to login if not signed in.
    async function requireAuth(loginUrl) {
        const { data: { user } } = await client.auth.getUser();
        if (!user) {
            window.location.replace(localPath(loginUrl, 'login.html') + '?next=' + encodeURIComponent(location.pathname));
            return null;
        }
        return user;
    }

    window.gp = { client, getTier, getUserProfile, signOut, requireAuth, checkDeletedAccount };

    // Notify the page that the client is ready.
    window.dispatchEvent(new CustomEvent('gp-ready'));
})();
