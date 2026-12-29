/** Contact details shown until an administrator saves others under Settings in the staff portal. */
export const SITE = {
  name: 'Wild Safari Tours',
  url: 'https://safari-tour-701eb.web.app',
  email: 'arungacreative@gmail.com',
  phoneDisplay: '+254 702398699',
  // Digits only, with country code.
  whatsapp: '254702398699',
  // Add the full profile address to show an icon in the footer. Empty ones stay hidden.
  social: { facebook: '', instagram: '', linkedin: '', x: '', tiktok: '', youtube: '' },
};

export const whatsappLink = (message) => `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(message)}`;
