/* =========================================================================
   Maestro de productos (SKU) y stock inicial del centro de distribución.
   Los datos son la única fuente de verdad: el HUD, el inventario y las
   misiones leen de aquí. Nada se inventa fuera del estado del mundo.
   ========================================================================= */

export const PRODUCTS = [
  { sku: 'ARR-001', name: 'Arroz extra 5 kg', cat: 'Abarrotes', unit: 'saco', weight: 5.1, vol: 0.009, temp: 'Ambiente', code: '7751234500019', price: 23.9, fragile: false },
  { sku: 'FID-001', name: 'Fideos tallarín 500 g', cat: 'Abarrotes', unit: 'paquete', weight: 0.52, vol: 0.0016, temp: 'Ambiente', code: '7751234500026', price: 3.4, fragile: false },
  { sku: 'ACE-001', name: 'Aceite vegetal 1 L', cat: 'Abarrotes', unit: 'botella', weight: 0.95, vol: 0.0013, temp: 'Ambiente', code: '7751234500033', price: 8.9, fragile: false },
  { sku: 'AZU-001', name: 'Azúcar rubia 1 kg', cat: 'Abarrotes', unit: 'bolsa', weight: 1.05, vol: 0.0018, temp: 'Ambiente', code: '7751234500040', price: 4.6, fragile: false },
  { sku: 'ATU-001', name: 'Atún en aceite 170 g', cat: 'Conservas', unit: 'lata', weight: 0.22, vol: 0.0004, temp: 'Ambiente', code: '7751234500057', price: 5.9, fragile: false },
  { sku: 'CON-001', name: 'Conserva de durazno 500 g', cat: 'Conservas', unit: 'lata', weight: 0.6, vol: 0.0009, temp: 'Ambiente', code: '7751234500064', price: 7.2, fragile: false },
  { sku: 'LEC-001', name: 'Leche evaporada 400 g', cat: 'Lácteos', unit: 'tarro', weight: 0.48, vol: 0.0006, temp: 'Refrigerado 2-8 °C', code: '7751234500071', price: 5.1, fragile: false },
  { sku: 'JUG-001', name: 'Jugo de naranja 1 L', cat: 'Bebidas', unit: 'botella', weight: 1.1, vol: 0.0014, temp: 'Refrigerado 2-8 °C', code: '7751234500088', price: 6.4, fragile: false },
  { sku: 'GAS-001', name: 'Gaseosa 1.5 L', cat: 'Bebidas', unit: 'botella', weight: 1.6, vol: 0.0021, temp: 'Ambiente', code: '7751234500095', price: 5.6, fragile: false },
  { sku: 'AGU-001', name: 'Agua mineral 2.5 L', cat: 'Bebidas', unit: 'botella', weight: 2.6, vol: 0.003, temp: 'Ambiente', code: '7751234500101', price: 4.2, fragile: false },
  { sku: 'DET-001', name: 'Detergente 900 g', cat: 'Limpieza', unit: 'bolsa', weight: 0.95, vol: 0.0024, temp: 'Ambiente', code: '7751234500118', price: 11.5, fragile: false },
  { sku: 'PAP-001', name: 'Papel higiénico 4 rollos', cat: 'Cuidado personal', unit: 'paquete', weight: 0.7, vol: 0.0055, temp: 'Ambiente', code: '7751234500125', price: 8.3, fragile: false },
  { sku: 'ELE-001', name: 'Licuadora 600 W', cat: 'Electrodomésticos', unit: 'caja', weight: 2.4, vol: 0.011, temp: 'Ambiente', code: '7751234500132', price: 129.9, fragile: true },
  { sku: 'ELE-002', name: 'Plancha a vapor 1200 W', cat: 'Electrodomésticos', unit: 'caja', weight: 1.5, vol: 0.007, temp: 'Ambiente', code: '7751234500149', price: 89.9, fragile: true }
];

export const PRODUCT = Object.fromEntries(PRODUCTS.map((p) => [p.sku, p]));

/** Stock inicial: [ubicación, sku, unidades] */
export const INITIAL_STOCK = [
  ['A-01-N1', 'ARR-001', 8], ['A-02-N1', 'ARR-001', 6], ['A-03-N1', 'FID-001', 14],
  ['A-04-N1', 'FID-001', 10], ['A-05-N2', 'ATU-001', 6], ['A-06-N2', 'ATU-001', 6],
  ['A-07-N2', 'ACE-001', 9], ['A-08-N2', 'ACE-001', 7],
  ['B-01-N1', 'AZU-001', 12], ['B-02-N1', 'ARR-001', 4], ['B-03-N2', 'ATU-001', 5],
  ['B-04-N2', 'LEC-001', 8], ['B-05-N2', 'LEC-001', 6], ['B-06-N1', 'DET-001', 6],
  ['B-07-N1', 'DET-001', 5], ['B-08-N3', 'PAP-001', 6],
  ['C-01-N1', 'JUG-001', 9], ['C-02-N1', 'JUG-001', 7], ['C-03-N1', 'GAS-001', 11],
  ['C-04-N2', 'GAS-001', 8], ['C-05-N2', 'AGU-001', 12], ['C-06-N2', 'AGU-001', 9],
  ['C-07-N1', 'JUG-001', 6], ['C-08-N1', 'CON-001', 5]
];

/** Clientes de reparto con su zona de clasificación */
export const CLIENTS = [
  { id: 'CLI-01', name: 'Bodega La Merced', dest: 'Norte', district: 'Av. Los Álamos 1450' },
  { id: 'CLI-02', name: 'Minimarket San Pedro', dest: 'Sur', district: 'Calle Comercio 320' },
  { id: 'CLI-03', name: 'Autoservicio El Sol', dest: 'Este', district: 'Av. Industrial 890' },
  { id: 'CLI-04', name: 'Distribuidora Andina', dest: 'Oeste', district: 'Jr. Progreso 77' }
];

/** Parámetros de costeo usados en el informe final (S/ por unidad) */
export const COSTOS = {
  horaHombre: 22.0,        // costo de mano de obra por hora
  costoPorCajaDia: 0.35,   // costo de almacenamiento
  costoPorKm: 3.8,         // costo de transporte por kilómetro
  penalidadError: 18.0     // penalidad por incidente logístico
};
