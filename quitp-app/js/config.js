'use strict';
/* Public Supabase settings. The publishable key is meant to ship to browsers; row-level
   security in the database decides what it can do. */
const SUPA_URL = 'https://ijnyzamrmwjwnfjptqej.supabase.co';
const SUPA_KEY = 'sb_publishable_ZR7n2O6VaKJyiReK_gdMdg_oM19v8bo';

/* Payments switch. Leave this false until all three are done: the memberships migration is applied,
   the `billing` and `stripe-webhook` functions are deployed with their Stripe secrets, and a test
   payment has gone through end to end. While false, nobody is asked to pay and nobody is locked out.
   Setting it true turns on the pay-to-enter gate for every signed-in user. */
const PAYMENTS_LIVE = false;

/* The address people can write to. Shown as Contact in Profile and on the Privacy and Terms pages.
   Leave empty to show no contact line. */
const CONTACT_EMAIL = '';
