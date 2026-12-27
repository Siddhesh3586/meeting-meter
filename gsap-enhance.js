/* MeetingMeter — "Taxi Fare Meter" motion (uniqueness pass).
   Animation personality: mechanical tick / clunk. Elements drop in
   short stepped increments (steps() ease) with a tiny rotation
   settle, like a meter flag flipping down and fare digits clicking
   over one by one — no smooth fades, no springy bounce.
   Safe by design:
   - No GSAP (CDN fail / offline)  -> does nothing, site works as before.
   - prefers-reduced-motion        -> does nothing.
   - Never hides content via CSS; initial states come from gsap.from only.
   - Transform/opacity only. Containers only — inputs, buttons and
     other interactive controls' internals are never animated.
   - Safety timer force-clears any leftover hidden state.
   - Idempotent: a second run is a no-op. */
(function () {
  "use strict";
  if (typeof window === "undefined") return;
  if (window.__gsapEnhanceDone) return;
  window.__gsapEnhanceDone = true;

  var gsap = window.gsap;
  if (!gsap) return; // CDN failed: leave the page exactly as it was.
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var hasST = typeof window.ScrollTrigger !== "undefined";
  if (hasST) gsap.registerPlugin(window.ScrollTrigger);

  var animated = []; // every element we touch, for the safety timer

  /* One meter clunk: drop from just above in 4 hard steps, flag
     tilts as it falls, then settles flat with a short power4 stop.
     Stagger makes batches click over like fare digits. */
  function clunkIn(targets, opts) {
    opts = opts || {};
    var list = (targets || []).filter(function (el) { return !!el; });
    if (!list.length) return;
    list.forEach(function (el) { animated.push(el); });
    gsap.from(list, {
      y: -16,
      rotation: -1.1,
      autoAlpha: 0,
      transformOrigin: "top left",
      duration: opts.duration || 0.4,
      stagger: opts.stagger != null ? opts.stagger : 0.07,
      delay: opts.delay || 0,
      ease: "steps(4)",
      overwrite: "auto",
      clearProps: "transform,opacity,visibility",
      scrollTrigger: opts.scrollTrigger || undefined,
      onComplete: function () {
        /* the settle: a 2px overshoot clunk back to rest */
        gsap.fromTo(list, { y: 2 }, {
          y: 0, duration: 0.12, ease: "power4.out",
          stagger: opts.stagger != null ? opts.stagger : 0.07,
          clearProps: "transform"
        });
      }
    });
  }

  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function pick(sel) {
    return Array.prototype.slice.call(document.querySelectorAll(sel)).filter(visible);
  }

  function run() {
    /* 1. Cab sign drops in first. */
    clunkIn([document.querySelector(".topbar")], { duration: 0.35 });

    /* 2. Hero: fare plate, headline, lede, preset keys, sample note —
       each clicks in like the next digit on the meter. */
    clunkIn(pick(".hero .eyebrow, .hero h1, .hero .lede, .hero .preset-row, .hero .sample-note"),
      { delay: 0.1, stagger: 0.09, duration: 0.42 });

    /* 3. The meter box itself: the big flag-flip. Container only —
       the title input and control keys inside are never targeted. */
    clunkIn([document.querySelector(".meter-card")], { delay: 0.45, duration: 0.5 });

    /* 4. Stat stubs click over left to right, fare-digit style. */
    clunkIn(pick(".stats .stat"), { delay: 0.75, stagger: 0.06, duration: 0.35 });

    /* 5. Fare-chart cards + footer clunk in on scroll. */
    var below = pick(".cols .card, main > .card, .how, .footer");
    if (hasST && below.length) {
      below.forEach(function (el) {
        clunkIn([el], {
          duration: 0.42,
          scrollTrigger: { trigger: el, start: "top 94%", once: true }
        });
      });
    } else {
      clunkIn(below, { delay: 0.9, stagger: 0.08 });
    }

    /* Safety net: nothing may stay hidden. Force-clear every touched
       element after 3.5s (covers ScrollTrigger/layout-shift edge cases;
       below-fold items simply lose their entrance, never their content). */
    setTimeout(function () {
      animated.forEach(function (el) {
        if (gsap.getProperty(el, "opacity") === 0) {
          gsap.set(el, { clearProps: "transform,opacity,visibility" });
        }
      });
    }, 3500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
