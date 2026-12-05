-- =============================================================================
-- Migration: 20261205000000_flat_weekday_weekend_base_prices.sql
-- Descrição: Divide o preço base individual de cada flat entre:
--   • preco_diaria: Dias úteis (segunda à sexta)
--   • preco_fim_de_semana: Dias não úteis / final de semana (sábado e domingo)
-- =============================================================================

alter table public.flats
  add column if not exists preco_fim_de_semana numeric(10, 2) check (preco_fim_de_semana >= 0);

update public.flats
set preco_fim_de_semana = preco_diaria
where preco_fim_de_semana is null;
