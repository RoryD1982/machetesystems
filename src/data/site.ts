export const site = {
  name: 'machete.systems',
  legalName: 'Machete Systems Pty Ltd',
  parent: { name: 'Smollan', url: 'https://smollan.com/' },
  phone: { display: '1300 622 438', href: 'tel:+611300622438' },
  email: 'hello@machete.systems',
  address: { line1: '150 Albert Rd', line2: 'South Melbourne VIC 3205' },
  hours: 'Mon–Fri, 8:30am–6pm AEST',
  social: {
    linkedin: 'https://www.linkedin.com/company/machetesystems/',
    facebook: 'https://www.facebook.com/machetesystems',
  },
  privacyUrl: 'https://machetesystems.com.au/privacy-policy-2/',
};

export const nav = [
  { label: 'Home', href: '/' },
  {
    label: 'Services',
    href: '/#services',
    children: [
      { label: 'Marketing Strategy', href: '/#strategy', desc: 'A plan to win in a crowded marketplace' },
      { label: 'Account Management', href: '/#account', desc: 'Turn-key Seller Central management' },
      { label: 'FBA Services', href: '/fba-services/', desc: 'Fulfilment by Amazon, set up right' },
    ],
  },
  { label: 'How we work', href: '/#process' },
  { label: 'News', href: '/news/' },
  { label: 'Contact', href: '/contact/' },
];

/** Free-licence photos from Unsplash (https://unsplash.com/license). */
export const photos = {
  warehouse: { id: 'photo-1553413077-190dd305871c', alt: 'Long warehouse aisle lined with racks of stock' },
  racking: { id: 'photo-1587293852726-70cdb56c2866', alt: 'Cardboard boxes stacked on white metal racking' },
  parcel: { id: 'photo-1631090157169-cb8d8fe483f5', alt: 'Person carrying a cardboard parcel' },
  packing: { id: 'photo-1648747067192-790595bc6d5e', alt: 'Small business owner packing an order at a table' },
  port: { id: 'photo-1494412519320-aa613dfb7738', alt: 'Aerial view of a shipping container yard' },
  team: { id: 'photo-1758873271740-f1fd6c6f1524', alt: 'Four people reviewing charts around a meeting table' },
  planning: { id: 'photo-1758873272562-aa5459cbf34b', alt: 'Two people planning with diagrams on a chalkboard' },
  openBoxes: { id: 'photo-1700165644892-3dd6b67b25bc', alt: 'Rows of open cardboard boxes' },
  labelledBox: { id: 'photo-1556227996-370b60576b84', alt: 'Labelled cardboard shipping box' },
  cargoShip: { id: 'photo-1670121180530-cfcba4438038', alt: 'Large cargo ship at a dock' },
  containers: { id: 'photo-1605732562084-f528a2154616', alt: 'Stacked orange shipping containers against a blue sky' },
  workshop: { id: 'photo-1758873271321-4d6b3526ef42', alt: 'Four people collaborating around a table with documents' },
  desks: { id: 'photo-1758691737421-86dd84bd2951', alt: 'Two colleagues discussing work at their desks' },
  floorBoxes: { id: 'photo-1609143739217-01b60dad1c67', alt: 'Cardboard boxes on a tiled floor' },
} as const;

export type PhotoKey = keyof typeof photos;

export function photoUrl(id: string, w: number, h?: number) {
  const params = new URLSearchParams({ auto: 'format', fit: 'crop', w: String(w), q: '72' });
  if (h) params.set('h', String(h));
  return `https://images.unsplash.com/${id}?${params}`;
}

export function photoSrcset(id: string, widths: number[], ratio?: number) {
  return widths.map((w) => `${photoUrl(id, w, ratio ? Math.round(w / ratio) : undefined)} ${w}w`).join(', ');
}

export const testimonials = [
  {
    quote:
      'After 2 years of frustration trying to get things going directly with Amazon, I was ready to give up. In just 45 days I have opened my official iHealth Amazon Store and my first shipment is going live today. My Amazon future looks brighter than ever.',
    name: 'Craig Simmonds',
    role: 'CEO & Founder, iHealth Labs Australia',
  },
  {
    quote:
      "We have a fairly large portfolio of brands that are top sellers but we have never found Amazon success. Since working with machete.systems, we've been able to really accelerate our brand presence and we are seeing a serious uptick in sales.",
    name: 'Tracey K',
    role: 'Brand Manager, FMCG Co',
  },
];

export const process = [
  {
    title: 'Research & analysis',
    body: 'We review your existing account set-up, talk with your sales, marketing and operations teams, and study how shoppers behave in your product niches.',
  },
  {
    title: 'Strategy & implementation',
    body: 'A brand-focused content strategy, sponsored advertising campaigns, A+ content pages and a Brand Store, designed and run for you.',
  },
  {
    title: 'Continuous improvement',
    body: 'Ongoing data analysis, listing and keyword optimisation, PPC monitoring and tuning, with regular status meetings and reporting.',
  },
];
