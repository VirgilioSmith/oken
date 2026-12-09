import type { Item, Settings } from '../domain/types';

export const CATEGORIES = ['Café', 'Bebidas frías', 'Panadería', 'Desayunos', 'Tienda'] as const;

const size = [
  { id: 'sm', name: 'Pequeño', priceDelta: 0 },
  { id: 'md', name: 'Mediano', priceDelta: 50 },
  { id: 'lg', name: 'Grande', priceDelta: 100 },
];
const milk = [
  { id: 'oat', name: 'Leche de avena', price: 75 },
  { id: 'shot', name: 'Shot extra', price: 100 },
  { id: 'vanilla', name: 'Vainilla', price: 60 },
];

export const SEED_ITEMS: Item[] = [
  { id: 'i1', name: 'Latte', sku: 'CAF-001', price: 475, category: 'Café', stock: null, variants: size, modifiers: milk, color: '#C7A17A' },
  { id: 'i2', name: 'Cappuccino', sku: 'CAF-002', price: 450, category: 'Café', stock: null, variants: size, modifiers: milk, color: '#A47551' },
  { id: 'i3', name: 'Americano', sku: 'CAF-003', price: 350, category: 'Café', stock: null, variants: size, modifiers: milk.slice(1), color: '#6F4E37' },
  { id: 'i4', name: 'Cold brew', sku: 'FRI-001', price: 525, category: 'Bebidas frías', stock: 18, variants: size.slice(1), color: '#3E2C23' },
  { id: 'i5', name: 'Limonada', sku: 'FRI-002', price: 395, category: 'Bebidas frías', stock: 3, color: '#F2D15C' },
  { id: 'i6', name: 'Agua mineral', sku: 'FRI-003', price: 250, category: 'Bebidas frías', stock: 40, color: '#8EC5FC' },
  { id: 'i7', name: 'Croissant', sku: 'PAN-001', price: 375, category: 'Panadería', stock: 12, color: '#E8B86D' },
  { id: 'i8', name: 'Muffin de arándanos', sku: 'PAN-002', price: 325, category: 'Panadería', stock: 0, color: '#7B6CF6' },
  { id: 'i9', name: 'Pan de banana', sku: 'PAN-003', price: 395, category: 'Panadería', stock: 6, color: '#D9A441' },
  { id: 'i10', name: 'Bagel con queso crema', sku: 'DES-001', price: 595, category: 'Desayunos', stock: 9, color: '#C9B79C' },
  { id: 'i11', name: 'Avocado toast', sku: 'DES-002', price: 995, category: 'Desayunos', stock: 7, modifiers: [{ id: 'egg', name: 'Huevo', price: 150 }], color: '#7FB069' },
  { id: 'i12', name: 'Café en grano 12 oz', sku: 'TIE-001', price: 1695, category: 'Tienda', stock: 24, color: '#5B3A29' },
  { id: 'i13', name: 'Taza térmica', sku: 'TIE-002', price: 2400, category: 'Tienda', stock: 4, color: '#2F4858' },
];

export const DEFAULT_SETTINGS: Settings = {
  tax: { id: 'sales', name: 'Sales tax', rate: 825, enabled: true },
  tipPresets: [1500, 1800, 2000],
  tipsEnabled: true,
  practiceMode: true,
  reader: { connected: true, battery: 82, name: 'Lector BT · R-12' },
  simulateDecline: false,
};
