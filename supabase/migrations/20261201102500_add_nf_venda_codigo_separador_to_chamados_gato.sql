-- Migration: Adiciona os campos nf_venda e codigo_separador exclusivamente na tabela chamados_gato
ALTER TABLE public.chamados_gato
  ADD COLUMN IF NOT EXISTS nf_venda TEXT,
  ADD COLUMN IF NOT EXISTS codigo_separador TEXT;
