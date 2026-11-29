-- Migration: Criação das tabelas do módulo GATO
CREATE TABLE IF NOT EXISTS public.chamados_gato (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  chamado TEXT NOT NULL,
  loja TEXT,
  parceiro TEXT,
  tipo TEXT,
  nf TEXT,
  valor NUMERIC,
  dt_fat DATE,
  cd TEXT,
  situacao TEXT,
  dt_abertura DATE,
  dt_finalizacao DATE,
  dt_programacao_pagamento DATE,
  dt_pagamento DATE,
  sla_status TEXT,
  status_pagamento TEXT,
  status_chamado TEXT,
  codigo_postagem TEXT,
  etiqueta_original TEXT,
  periodo DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índice único por chamado e índices de busca
CREATE UNIQUE INDEX IF NOT EXISTS uq_chamados_gato_chamado ON public.chamados_gato(chamado);
CREATE INDEX IF NOT EXISTS idx_chamados_gato_dt_abertura ON public.chamados_gato(dt_abertura);
CREATE INDEX IF NOT EXISTS idx_chamados_gato_status ON public.chamados_gato(status_chamado);
CREATE INDEX IF NOT EXISTS idx_chamados_gato_loja ON public.chamados_gato(loja);
CREATE INDEX IF NOT EXISTS idx_chamados_gato_cd ON public.chamados_gato(cd);

GRANT ALL ON public.chamados_gato TO service_role;
ALTER TABLE public.chamados_gato ENABLE ROW LEVEL SECURITY;

-- Trigger update_updated_at_column
DROP TRIGGER IF EXISTS update_chamados_gato_updated_at ON public.chamados_gato;
CREATE TRIGGER update_chamados_gato_updated_at BEFORE UPDATE ON public.chamados_gato
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger log_changes para auditoria
DROP TRIGGER IF EXISTS trg_audit_gato ON public.chamados_gato;
CREATE TRIGGER trg_audit_gato AFTER INSERT OR UPDATE OR DELETE ON public.chamados_gato
FOR EACH ROW EXECUTE FUNCTION public.log_changes();

-- -------------------------------------------------------------
-- Tabela de Referências do GATO
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chamados_gato_referencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chamado_id UUID NOT NULL REFERENCES public.chamados_gato(id) ON DELETE CASCADE,
  referencia TEXT,
  cor TEXT,
  tamanho TEXT,
  fornecedor TEXT,
  descricao TEXT,
  quantidade NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chamados_gato_referencias_chamado ON public.chamados_gato_referencias(chamado_id);
GRANT ALL ON public.chamados_gato_referencias TO service_role;
ALTER TABLE public.chamados_gato_referencias ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_chamados_gato_referencias_updated ON public.chamados_gato_referencias;
CREATE TRIGGER trg_chamados_gato_referencias_updated
  BEFORE UPDATE ON public.chamados_gato_referencias
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_audit_gato_refs ON public.chamados_gato_referencias;
CREATE TRIGGER trg_audit_gato_refs AFTER INSERT OR UPDATE OR DELETE ON public.chamados_gato_referencias
FOR EACH ROW EXECUTE FUNCTION public.log_changes();

-- -------------------------------------------------------------
-- Tabela de Etapas do GATO
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chamados_gato_etapas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chamado_id UUID NOT NULL REFERENCES public.chamados_gato(id) ON DELETE CASCADE,
  tarefa_id UUID REFERENCES public.tarefas_catalogo(id) ON DELETE SET NULL,
  nome_tarefa TEXT NOT NULL,
  dias_uteis_previsto INTEGER,
  dt_inicio DATE,
  dt_fim DATE,
  dias_uteis_real INTEGER,
  sla_status TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chamados_gato_etapas_chamado ON public.chamados_gato_etapas(chamado_id);
GRANT ALL ON public.chamados_gato_etapas TO service_role;
ALTER TABLE public.chamados_gato_etapas ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_chamados_gato_etapas_updated ON public.chamados_gato_etapas;
CREATE TRIGGER trg_chamados_gato_etapas_updated
  BEFORE UPDATE ON public.chamados_gato_etapas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_audit_gato_etapas ON public.chamados_gato_etapas;
CREATE TRIGGER trg_audit_gato_etapas AFTER INSERT OR UPDATE OR DELETE ON public.chamados_gato_etapas
FOR EACH ROW EXECUTE FUNCTION public.log_changes();

-- Permissões para aiiliana_readonly se o role existir
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aiiliana_readonly') THEN
    GRANT SELECT ON public.chamados_gato TO aiiliana_readonly;
    GRANT SELECT ON public.chamados_gato_referencias TO aiiliana_readonly;
    GRANT SELECT ON public.chamados_gato_etapas TO aiiliana_readonly;
  END IF;
END $$;

-- -------------------------------------------------------------
-- Coluna aplica_gato em tarefas_catalogo e etapas_catalogo
-- -------------------------------------------------------------
ALTER TABLE public.tarefas_catalogo ADD COLUMN IF NOT EXISTS aplica_gato BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'etapas_catalogo') THEN
    ALTER TABLE public.etapas_catalogo ADD COLUMN IF NOT EXISTS aplica_gato BOOLEAN NOT NULL DEFAULT false;
  END IF;
END $$;

-- -------------------------------------------------------------
-- Cadastrar / atualizar situações do GATO em tarefas_catalogo
-- -------------------------------------------------------------
-- 1. Insere situações que ainda não existem
INSERT INTO public.tarefas_catalogo (nome, dias_uteis, aplica_faltas, aplica_sobras, aplica_recall, aplica_gato, ativo, ordem)
SELECT v.nome, v.dias_uteis, false, false, false, true, true, v.ordem
FROM (VALUES
  ('Enviar Modelo NF Espelho', 2, 20),
  ('Confirmação CD', 3, 21),
  ('Emitir Código de postagem', 2, 22),
  ('Código postagem solicitado', 3, 23),
  ('Aguardando Postagem', 5, 24),
  ('Solicitar programação ressarcimento', 3, 25),
  ('Solicitado Provisionamento', 5, 26),
  ('Aguardando NF Espelho', 3, 27),
  ('Validação NF Espelho', 4, 28),
  ('Aguardando NFD', 3, 29),
  ('Emitir NFD', 2, 30),
  ('Dados Bancários', 2, 31),
  ('Sem retorno (Finalizado)', 1, 32),
  ('Finalizado', 1, 33)
) AS v(nome, dias_uteis, ordem)
WHERE NOT EXISTS (
  SELECT 1 FROM public.tarefas_catalogo t
  WHERE LOWER(TRIM(t.nome)) = LOWER(TRIM(v.nome))
);

-- 2. Garante que todas as situações do fluxo GATO fiquem com aplica_gato = true
UPDATE public.tarefas_catalogo
SET aplica_gato = true
WHERE LOWER(TRIM(nome)) IN (
  'aguardando nf espelho',
  'enviar modelo nf espelho',
  'validação nf espelho',
  'validacao nf espelho',
  'aguardando nfd',
  'emitir nfd',
  'confirmação cd',
  'confirmacao cd',
  'emitir código de postagem',
  'emitir codigo de postagem',
  'código postagem solicitado',
  'codigo postagem solicitado',
  'aguardando postagem',
  'dados bancários',
  'dados bancarios',
  'solicitar programação ressarcimento',
  'solicitar programacao ressarcimento',
  'solicitado provisionamento',
  'sem retorno (finalizado)',
  'finalizado'
);
