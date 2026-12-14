// Error reports, performance and logs (Sentry) and usage counts (PostHog), both on their free plans.
// Each one stays off while its key below is empty. Nothing about the user's tasks,
// notes or file paths is sent: only errors, timings, warnings and an "app opened" event.
const WEEKARE_SENTRY_DSN = 'https://2d53353b8f3b81184bfaabd3f4162609@o4512594456936448.ingest.us.sentry.io/4512594489114624'; // Sentry project iwghsian/weekare
const WEEKARE_POSTHOG_KEY = 'phc_sQETivAaQ9xuwBJtC8bwwhsSE7govxPveoLDvhaHAC4b'; // PostHog "Default project" (US). Public key, safe to ship.
const WEEKARE_POSTHOG_HOST = 'https://us.i.posthog.com';

(()=>{
  const load=(src,ready)=>{const s=document.createElement('script');s.src=src;s.async=true;s.crossOrigin='anonymous';s.onload=ready;document.head.appendChild(s);};
  const platform=/Android/.test(navigator.userAgent)?'android':location.protocol==='file:'?'windows':'web';
  const local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const version=typeof APP_VERSION==='string'?APP_VERSION:'unknown';
  const base=path=>String(path||'').split(/[\\/]/).pop(); // drop folders (they can hold the Windows user name)
  const noQuery=url=>String(url||'').replace(/[?#].*$/,'');

  if(WEEKARE_SENTRY_DSN)load('https://browser.sentry-cdn.com/11.27.0/bundle.tracing.logs.metrics.min.js',()=>{
    Sentry.init({
      dsn:WEEKARE_SENTRY_DSN,release:'weekare@'+version,environment:local?'development':platform,
      sendDefaultPii:false,
      integrations:[
        // No sentry-trace headers on sync requests: the sync server would refuse them.
        Sentry.browserTracingIntegration({tracePropagationTargets:[]}),
        Sentry.consoleLoggingIntegration({levels:['warn','error']})
      ],
      tracesSampleRate:local?1.0:0.1,
      // Click and input breadcrumbs can carry task titles; request ones lose their query strings.
      beforeBreadcrumb(b){
        if(b.category==='ui.click'||b.category==='ui.input'||b.category==='console')return null;
        if(b.data?.url)b.data.url=noQuery(b.data.url);
        return b;
      },
      beforeSend(event){
        if(event.request)event.request={};
        for(const ex of event.exception?.values||[])for(const f of ex.stacktrace?.frames||[])f.filename=base(f.filename);
        return event;
      },
      beforeSendTransaction(event){
        if(event.request)event.request={};
        if(platform==='windows'||platform==='android')event.transaction='app';
        for(const s of event.spans||[])if(s.description)s.description=noQuery(s.description).replace(/file:\/\/\/\S*/g,m=>base(m));
        return event;
      }
    });
  });

  if(WEEKARE_POSTHOG_KEY)load(WEEKARE_POSTHOG_HOST.replace('.i.posthog.com','-assets.i.posthog.com')+'/static/array.js',()=>{
    posthog.init(WEEKARE_POSTHOG_KEY,{
      api_host:WEEKARE_POSTHOG_HOST,persistence:'localStorage',
      autocapture:false,capture_pageview:false,capture_pageleave:false,disable_session_recording:true,disable_surveys:true,
      capture_exceptions:false, // errors go to Sentry
      property_denylist:['$current_url','$pathname','$host','$referrer','$referring_domain','$initial_current_url','$initial_pathname','$initial_referrer','$initial_referring_domain','$initial_host']
    });
    posthog.capture('app_opened',{platform,version});
  });
})();
