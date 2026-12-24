'use strict';
/* Public Supabase settings. The publishable key is meant to ship to browsers; row-level
   security in the database decides what it can do. */
const SUPA_URL = 'https://ijnyzamrmwjwnfjptqej.supabase.co';
const SUPA_KEY = 'sb_publishable_ZR7n2O6VaKJyiReK_gdMdg_oM19v8bo';

/* Payments switch. True turns on the pay-to-enter gate for every signed-in user; false asks nobody to pay
   and locks nobody out. It went on 13 December 2026, once the memberships migrations were applied and the
   `billing` and `stripe-webhook` functions were deployed with the live Stripe secrets. */
const PAYMENTS_LIVE = true;

/* The address people can write to. Shown as Contact in Profile and on the Privacy and Terms pages.
   Leave empty to show no contact line. */
const CONTACT_EMAIL = 'winninglogo@gmail.com';

/* The mobile app (../mobile) reads the same settings. */
if (typeof module !== 'undefined') module.exports = { SUPA_URL, SUPA_KEY, PAYMENTS_LIVE, CONTACT_EMAIL };
