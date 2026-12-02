-- Migration: Adiciona Bairro/Distrito, CEP, Município, UF e Inscrição Estadual na tabela cds e popula PB e ES
ALTER TABLE public.cds
  ADD COLUMN IF NOT EXISTS bairro TEXT,
  ADD COLUMN IF NOT EXISTS cep TEXT,
  ADD COLUMN IF NOT EXISTS municipio TEXT,
  ADD COLUMN IF NOT EXISTS uf TEXT,
  ADD COLUMN IF NOT EXISTS inscricao_estadual TEXT;

-- Popula os dados iniciais de PB e ES apenas onde ainda estiverem vazios
UPDATE public.cds
SET
  endereco = COALESCE(NULLIF(TRIM(endereco), ''), 'R MANOEL CESAR DE MELO, S/N GALPAOCT'),
  bairro = COALESCE(NULLIF(TRIM(bairro), ''), 'DISTRITO INDUSTRIAL DE ALHANDRA'),
  cep = COALESCE(NULLIF(TRIM(cep), ''), '58.320-000'),
  municipio = COALESCE(NULLIF(TRIM(municipio), ''), 'ALHANDRA'),
  uf = COALESCE(NULLIF(TRIM(uf), ''), 'PB'),
  inscricao_estadual = COALESCE(NULLIF(TRIM(inscricao_estadual), ''), '163885761')
WHERE UPPER(TRIM(nome)) = 'PB';

UPDATE public.cds
SET
  endereco = COALESCE(NULLIF(TRIM(endereco), ''), 'AVENIDA SETECENTOS, S/N QUADRA 12 - GALPAO 2 - MOD 01 - TIMS'),
  bairro = COALESCE(NULLIF(TRIM(bairro), ''), 'TERMINAL INTERMODAL DA SERRA'),
  cep = COALESCE(NULLIF(TRIM(cep), ''), '29.161-414'),
  municipio = COALESCE(NULLIF(TRIM(municipio), ''), 'SERRA'),
  uf = COALESCE(NULLIF(TRIM(uf), ''), 'ES'),
  inscricao_estadual = COALESCE(NULLIF(TRIM(inscricao_estadual), ''), '83500162')
WHERE UPPER(TRIM(nome)) = 'ES';
