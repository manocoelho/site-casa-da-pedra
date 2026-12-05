-- =============================================================================
-- Migration: 20261205010000_flat_amenities.sql
-- Descrição: Adiciona suporte a "Comodidades inclusas" personalizáveis por flat.
-- =============================================================================

alter table public.flats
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
where comodidades is null;
