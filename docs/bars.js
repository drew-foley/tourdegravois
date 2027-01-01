// Ordered along Gravois from the downtown end to the Sappington end.
// mi = approximate distance from Syberg's; negative is southwest.
const BARS = [
  { name: "Friendly's", at: '3503 Roger Pl', mi: 3.3, hours: '11 AM to 1:30 AM, some listings say 1 AM', tel: '314-771-2040', about: 'Sports bar and grill in Tower Grove, a few blocks off Gravois.' },
  { name: 'Sports Zone Bevo', at: '4600 Gravois Ave', mi: 2.5, hours: 'Open until 1:30 AM', about: 'Sports bar with TVs, keno and darts.' },
  { name: "Tim's Chrome Bar", at: '4736 Gravois Ave', mi: 2.3, hours: "9 AM to 1 AM, listed for New Year's Day", about: 'Plain storefront outside, psychedelic lounge inside. Steps from the Bevo Mill windmill.' },
  { name: 'The Heavy Anchor', at: '5226 Gravois Ave', mi: 2.1, hours: '5 PM to 1:30 AM', about: 'Dive bar and music venue. Its owners are reportedly closing up January 9, so this may be last call.' },
  { name: 'Arkadin Cinema & Bar', at: '5228 Gravois Ave', mi: 2.1, hours: '5 PM to 10 PM', about: 'Tiny movie theater with a bar, next door to The Heavy Anchor.' },
  { name: "Pepper's Bar & Grill", at: '5452 Gravois Ave', mi: 1.9, hours: '11 AM to 1:30 AM', tel: '314-352-9909', about: 'Neighborhood sports bar with a kitchen.' },
  { name: 'Bevo Caffe Lounge', at: '5822 Gravois Ave', mi: 1.7, hours: 'Open Fridays, times not confirmed', about: 'Coffee, food and cocktails.' },
  { name: 'Caddy Shack', at: '4679 Oldenburg Ave', mi: 0.4, hours: '11 AM to 1:30 AM', tel: '314-328-1936', about: 'Neighborhood tavern just off Gravois with a big patio and a firepit. Reportedly cash only with no kitchen, so eat first.' },
  { name: "Syberg's", at: '7802 Gravois Rd', mi: 0, hours: '11 AM to 1 AM', tel: '314-832-3560', about: 'The starting line. The family opened this flagship in 1980.' },
  { name: 'River City Pub', at: '7906 Gravois Rd', mi: -0.1, hours: '1 PM to 1:30 AM, some listings say 3 PM', tel: '314-353-9921', about: "Karaoke bar a block from Syberg's. The easiest second stop there is." },
  { name: '9 Mile Garden', at: '9375 Gravois Rd', mi: -1.3, hours: 'Opens 4 PM, winter hours vary', tel: '314-390-2806', about: 'Food truck garden with a bar and a big indoor room.' },
  { name: 'The Clubhouse', at: '9420 Gravois Rd', mi: -1.3, hours: '11 AM to 1:30 AM', tel: '314-696-2285', about: 'Affton sports bar and grill, once the Ten Mile House.' },
  { name: 'The Lounge', at: '11569 Gravois Rd', mi: -4.6, hours: '11 AM to 1:30 AM', tel: '314-756-2000', about: 'Small, relaxed dive in Sappington. The far end of the tour, so get a ride.' },
];
