-- Migration: Criação da tabela de Cadastro de CDs (ES, PB, TO e novos) com CNPJ e Endereço
CREATE TABLE IF NOT EXISTS public.cds (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  cnpj TEXT,
  endereco TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON public.cds FROM anon, authenticated;
GRANT ALL ON public.cds TO service_role;
ALTER TABLE public.cds ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_cds_updated ON public.cds;
CREATE TRIGGER trg_cds_updated
  BEFORE UPDATE ON public.cds
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_audit_cds ON public.cds;
CREATE TRIGGER trg_audit_cds
  AFTER INSERT OR UPDATE OR DELETE ON public.cds
  FOR EACH ROW EXECUTE FUNCTION public.log_changes();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aiiliana_readonly') THEN
    GRANT SELECT ON public.cds TO aiiliana_readonly;
  END IF;
END $$;

-- Popula os CDs já utilizados no sistema (ES, PB, TO e demais existentes)
INSERT INTO public.cds (nome) VALUES ('ES'), ('PB'), ('TO')
ON CONFLICT (nome) DO NOTHING;

INSERT INTO public.cds (nome)
SELECT DISTINCT UPPER(TRIM(cd))
FROM (
  SELECT cd FROM public.chamados_faltas
  UNION
  SELECT cd FROM public.chamados_recall
  UNION
  SELECT cd FROM public.chamados_gato
  UNION
  SELECT cd FROM public.conferentes
) t
WHERE cd IS NOT NULL AND TRIM(cd) <> ''
ON CONFLICT (nome) DO NOTHING;
