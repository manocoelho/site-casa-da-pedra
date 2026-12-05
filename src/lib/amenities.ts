export const DEFAULT_FLAT_AMENITIES: string[] = [
  "Wi-Fi de alta velocidade",
  "Cozinha equipada",
  "Ar-condicionado",
  "Estacionamento gratuito",
  "Chuveiro com aquecimento",
  "Vista para as serras",
];

export const SUGGESTED_AMENITIES: string[] = [
  "Wi-Fi de alta velocidade",
  "Cozinha equipada",
  "Ar-condicionado",
  "Estacionamento gratuito",
  "Chuveiro com aquecimento",
  "Vista para as serras",
  "Frigobar",
  "Smart TV",
  "Roupa de cama e banho",
  "Cafeteira",
  "Micro-ondas",
  "Varanda / Rede",
  "Área de churrasco",
  "Secador de cabelo",
  "Ferro de passar",
  "Pet friendly",
];

export const AMENITIES_MIGRATION_SQL = `alter table public.flats
  add column if not exists comodidades text[] default array[
    'Wi-Fi de alta velocidade',
    'Cozinha equipada',
    'Ar-condicionado',
    'Estacionamento gratuito',
    'Chuveiro com aquecimento',
    'Vista para as serras'
  ]::text[];

update public.flats
set comodidades = array[
  'Wi-Fi de alta velocidade',
  'Cozinha equipada',
  'Ar-condicionado',
  'Estacionamento gratuito',
  'Chuveiro com aquecimento',
  'Vista para as serras'
]::text[]
where comodidades is null;`;

/**
 * Retorna a lista de comodidades inclusas de um flat.
 * Usa as comodidades padrão caso a coluna ainda seja nula no banco.
 */
export function getFlatAmenities(flat: {
  comodidades?: string[] | null;
}): string[] {
  if (Array.isArray(flat.comodidades)) {
    return flat.comodidades.map((item) => item.trim()).filter(Boolean);
  }
  return [...DEFAULT_FLAT_AMENITIES];
}
