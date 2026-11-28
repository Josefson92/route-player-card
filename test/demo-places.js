// Invented demo places in western Prague and the trips between them.
// Changing them requires regenerating the road geometry: node test/make-demo-routes.mjs

export const PLACES = {
  home: [50.0905, 14.3505],   // Petřiny
  work: [50.1035, 14.3920],   // Dejvice
  shop: [50.0960, 14.3700],   // Vokovice
  school: [50.0840, 14.3640], // Břevnov
  park: [50.0830, 14.3320],   // Obora Hvězda
};

/** Trip name → [OSRM profile, from, to]. Alice and the car drive, Bob walks. */
export const ROUTE_LEGS = {
  homeToWork: ['car', 'home', 'work'],
  workToShop: ['car', 'work', 'shop'],
  shopToHome: ['car', 'shop', 'home'],
  homeToSchool: ['foot', 'home', 'school'],
  schoolToPark: ['foot', 'school', 'park'],
  parkToHome: ['foot', 'park', 'home'],
};
