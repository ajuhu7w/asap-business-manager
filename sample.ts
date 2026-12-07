import type { Customer, Product, Transaction } from './types'

export const DEFAULT_CATEGORIES = [
  'Fire Extinguishers',
  'Refill Materials',
  'Spare Parts',
  'Safety Equipment',
  'Detection & Alarms',
  'Signs & Lighting',
  'Protective Gear',
]

const daysAgo = (days: number, hour = 10, minute = 0) => {
  const d = new Date()
  d.setDate(d.getDate() - days)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

const p = (
  id: string, name: string, sku: string, category: string, description: string,
  costPrice: number, sellingPrice: number, stock: number, minStock: number, age: number,
  supplierName = '', supplierUrl = '',
): Product => ({ id, name, sku, category, description, image: null, costPrice, sellingPrice, priceUsd: null, priceEur: null, stock, minStock, trackStock: true, supplierName, supplierUrl, status: 'active', createdAt: daysAgo(age) })

export const SAMPLE_PRODUCTS: Product[] = [
  p('p1', 'ABC Powder Extinguisher 6 kg', 'EXT-ABC-6', 'Fire Extinguishers', 'Multi-purpose dry powder for class A, B and C fires. Wall bracket included.', 310, 450, 24, 10, 120),
  p('p2', 'ABC Powder Extinguisher 2 kg', 'EXT-ABC-2', 'Fire Extinguishers', 'Compact extinguisher for cars, kitchens and small offices.', 140, 210, 6, 10, 118, 'Sample Safety Supplier', 'https://www.example.com/abc-extinguisher-2kg'),
  p('p3', 'CO₂ Extinguisher 5 kg', 'EXT-CO2-5', 'Fire Extinguishers', 'For electrical fires and server rooms. Leaves no residue.', 520, 760, 12, 5, 110),
  p('p4', 'Foam Extinguisher 9 L', 'EXT-FOAM-9', 'Fire Extinguishers', 'AFFF foam for class A and B fires.', 380, 560, 3, 4, 96, 'Sample Safety Supplier', 'https://www.example.com/foam-extinguisher-9l'),
  p('p5', 'ABC Refill Powder 25 kg', 'REF-ABC-25', 'Refill Materials', '25 kg bag of ABC dry chemical powder for refills.', 610, 890, 18, 6, 90),
  p('p6', 'CO₂ Refill (per kg)', 'REF-CO2-KG', 'Refill Materials', 'Carbon dioxide refill, charged per kilogram.', 38, 65, 140, 40, 88),
  p('p7', 'Pressure Gauge 15 bar', 'SP-GAUGE-15', 'Spare Parts', 'Replacement gauge for stored-pressure extinguishers.', 22, 45, 60, 20, 80),
  p('p8', 'Discharge Hose 6 kg', 'SP-HOSE-6', 'Spare Parts', 'Replacement hose with nozzle for 6 kg extinguishers.', 35, 70, 0, 10, 75, 'Sample Parts Supplier (WhatsApp)', 'https://wa.me/5970000000?text=Hello%2C%20I%20would%20like%20to%20order%20Discharge%20Hose%206%20kg'),
  p('p9', 'Fire Blanket 1.2 × 1.2 m', 'SE-BLANKET-12', 'Safety Equipment', 'Glass-fibre fire blanket in quick-release pouch.', 95, 165, 30, 8, 60),
  p('p10', 'Hose Reel 30 m', 'SE-REEL-30', 'Safety Equipment', 'Swinging hose reel with 30 m hose and nozzle.', 1450, 2150, 4, 2, 52),
  p('p11', 'Smoke Detector (battery)', 'DA-SMOKE-B', 'Detection & Alarms', 'Optical smoke detector with 10-year battery.', 85, 155, 45, 15, 40),
  p('p12', 'Emergency Exit Sign LED', 'SL-EXIT-LED', 'Signs & Lighting', 'Illuminated exit sign with 3-hour battery backup.', 210, 340, 9, 5, 30),
  p('p13', 'Fire Helmet', 'PG-HELMET', 'Protective Gear', 'Firefighter helmet with visor, adjustable.', 480, 720, 5, 2, 20),
]

let n = 0
const tx = (type: Transaction['type'], productId: string, quantity: number, amount: number, date: string, reference: string, customer?: string): Transaction =>
  ({ id: `t${++n}`, type, productId, productName: SAMPLE_PRODUCTS.find(p => p.id === productId)?.name ?? '', change: type === 'sale' ? -quantity : quantity, quantity, amount, date, reference, customer })

export const SAMPLE_TRANSACTIONS: Transaction[] = [
  tx('sale', 'p1', 4, 1800, daysAgo(0, 9, 12), 'Sale #1048', 'Omni Supply N.V.'),
  tx('sale', 'p11', 6, 930, daysAgo(0, 10, 40), 'Sale #1049', 'Walk-in customer'),
  tx('sale', 'p6', 12, 780, daysAgo(0, 11, 5), 'Sale #1050', 'SellingDrip'),
  tx('restock', 'p5', 10, 6100, daysAgo(1, 15, 30), 'Purchase from Safety Imports'),
  tx('sale', 'p3', 2, 1520, daysAgo(1, 13, 10), 'Sale #1047', 'Paramaribo Hotel'),
  tx('sale', 'p9', 3, 495, daysAgo(2, 16, 45), 'Sale #1046', 'Walk-in customer'),
  tx('sale', 'p2', 5, 1050, daysAgo(3, 10, 20), 'Sale #1045', 'Lelydorp Bakery'),
  tx('restock', 'p7', 30, 660, daysAgo(4, 9, 0), 'Purchase from Gauge Co.'),
]

export const SAMPLE_BUSINESS = {
  name: 'FireSafety (demo)', phone: '+597 000 0000', address: 'Paramaribo', footer: '', language: 'nl' as const, taxRate: 0,
  email: 'info@example.sr', kkf: '00000', vatNumber: '', bankDetails: 'DSB 000.000.000', logo: null, dueDays: 30,
}

const k = (id: string, firstName: string, lastName: string, position: string, phone: string, email = '') =>
  ({ id, firstName, lastName, name: `${firstName} ${lastName}`.trim(), position, phone, email })

export const SAMPLE_CUSTOMERS: Customer[] = [
  { id: 'c1', kind: 'company', name: 'Suralco Office Park', address: 'Paranam', phone: '+597 400100', email: 'facilities@example.sr', registrationNo: '12345', taxId: '', contacts: [
    k('k1', 'Ravi', 'Jairam', 'Facility manager', '+597 8000001', 'ravi@example.sr'), k('k2', 'Anita', 'Sewdien', 'Purchasing', '+597 8000003')] },
  { id: 'c2', kind: 'company', name: 'Hotel Torarica', address: 'Mr. L.J. Rietbergplein 1, Paramaribo', phone: '+597 8000002', email: '', registrationNo: '', taxId: '', contacts: [] },
  { id: 'c3', kind: 'company', name: 'Bakkerij De Vries', address: 'Kernkampweg 12', phone: '', email: '', registrationNo: '', taxId: '', contacts: [k('k3', 'Jan', 'de Vries', 'Owner', '+597 8000004')] },
  { id: 'c4', kind: 'person', name: 'Shanti Ramdin', address: 'Lelydorp', phone: '+597 8000005', email: '', registrationNo: '', taxId: '', contacts: [] },
]
