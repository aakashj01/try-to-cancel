// ============================================================================
//  Try to Cancel: site settings
//  Edit this file before you deploy. Anything left empty is hidden on the site.
// ============================================================================

window.TTC_CONFIG = {
  // Your X handle without the @. Shows "Made by @you" and adds "via @you" to shared posts.
  creatorHandle: '',

  // Donation links. Add as many as you like; empty urls are skipped.
  // Examples: https://ko-fi.com/yourname, https://buymeacoffee.com/yourname,
  // a Stripe Payment Link (https://buy.stripe.com/...), https://paypal.me/yourname,
  // https://github.com/sponsors/yourname
  donate: [
    { label: 'Buy me a coffee', url: '' },
    { label: 'Tip on Ko-fi', url: '' },
    { label: 'Chip in with card', url: '' },
  ],

  // Sponsor slot. If name and url are set, the sponsor is shown on the landing
  // and result pages. If not, and contactEmail is set, a "Sponsor this game"
  // pitch is shown instead.
  sponsor: {
    name: '',
    url: '',
    line: '',          // one short sentence, e.g. "Track and cancel subscriptions in one tap."
    contactEmail: '',  // where sponsorship enquiries should go
  },

  // Optional extra links shown under the donation buttons.
  newsletterUrl: '',   // e.g. your Substack or Beehiiv: "Get my next game first"
  merchUrl: '',        // e.g. a print-on-demand "I cancelled" t-shirt

  // Cloudflare Web Analytics token (free, no cookies). Dashboard > Analytics & Logs > Web Analytics.
  analyticsToken: '',
};
