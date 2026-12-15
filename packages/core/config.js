/* Business rules, in one place. These mirror what the Supabase functions will enforce;
   the numbers are pilot placeholders until you set the real ones. */
export const CONFIG = {
  currency: 'GHS',
  // fare = base + per_km * road distance, plus a size surcharge, rounded UP to the next 50 pesewas, never below min
  fares: {
    motorbike: { base: 8, perKm: 2.8, min: 12, label: 'Motorbike', blurb: 'Fast through traffic. Up to a medium box.', speedKmh: 26 },
    moto_king: { base: 14, perKm: 4.2, min: 20, label: 'Moto king', blurb: 'The tricycle. Big loads, sacks and crates.', speedKmh: 20 },
  },
  sizeSurcharge: { small: 0, medium: 3, large: 8 },
  sizes: {
    small: { label: 'Small', blurb: 'Fits in a hand', example: 'Envelope, phone, food pack', icon: 'envelope-simple' },
    medium: { label: 'Medium', blurb: 'Fits on a lap', example: 'Shoebox, groceries, cloth', icon: 'package' },
    large: { label: 'Large', blurb: 'Needs both arms', example: 'Crate, sack, small appliance', icon: 'cube-focus' },
  },
  contents: [
    { id: 'food', label: 'Food', icon: 'bowl-food' },
    { id: 'documents', label: 'Documents', icon: 'file-text' },
    { id: 'clothes', label: 'Clothes', icon: 't-shirt' },
    { id: 'phone', label: 'Electronics', icon: 'lightning' },
    { id: 'medicine', label: 'Medicine', icon: 'pill' },
    { id: 'gift', label: 'Gift', icon: 'gift' },
    { id: 'other', label: 'Other', icon: 'dots-three' },
  ],
  commissionRate: 0.15,      // company share of each fare, debited from the rider wallet (riders keep the cash)
  creditLimit: 100,          // a rider can owe up to this much commission before they must top up to go online
  offerSeconds: 30,          // how long a rider has to accept an offer
  maxOfferRounds: 6,         // riders tried before the request is flagged to dispatch
  handoverAttempts: 5,       // wrong codes before the code locks
  map: { center: [-0.8393, 9.4034], bounds: [[-1.10, 9.20], [-0.60, 9.65]] },
  support: { phone: '0302 000 000', whatsapp: '233302000000' },
};

export function fareFor({ distanceKm, vehicle = 'motorbike', size = 'small' }) {
  const f = CONFIG.fares[vehicle];
  const raw = f.base + f.perKm * distanceKm + (CONFIG.sizeSurcharge[size] || 0);
  return Math.max(f.min, Math.ceil(raw * 2) / 2);
}
export function etaMinutes(distanceKm, vehicle = 'motorbike') {
  return Math.max(3, Math.round((distanceKm / CONFIG.fares[vehicle].speedKmh) * 60 + 2));
}
export const commissionOn = (fare) => Math.round(fare * CONFIG.commissionRate * 100) / 100;
