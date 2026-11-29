-- =========================================================================
-- MIGRATION CONSOLIDADA: MÓDULO GATO (TABELAS + DADOS DA PLANILHA)
-- =========================================================================
-- Pode ser executado integralmente no SQL Editor do Supabase.
-- É 100% idempotente (pode rodar múltiplas vezes com ON CONFLICT / IF NOT EXISTS).
-- =========================================================================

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


-- =========================================================================
-- INSERÇÃO DOS CHAMADOS IMPORTADOS DA PLANILHA (475 REGISTROS)
-- =========================================================================

INSERT INTO public.chamados_gato (
  chamado, loja, parceiro, tipo, nf, valor, dt_fat, cd, situacao,
  dt_abertura, dt_finalizacao, dt_programacao_pagamento, dt_pagamento,
  sla_status, status_pagamento, status_chamado, codigo_postagem, etiqueta_original, periodo
) VALUES
  ('33276', '518', '1305314', 'Franquia', '27', 136.85, NULL, 'ES', 'Validação NF Espelho', '2025-10-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-10-01'),
  ('33678', '34', '344', 'Franquia', '2920', 37.35, NULL, 'ES', 'Validação NF Espelho', '2026-01-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-01-01'),
  ('33737', '126', '716810', 'Franquia', '2319', 65.94, NULL, 'ES', 'Validação NF Espelho', '2025-01-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-01-01'),
  ('33764', '379', '1228937', 'Franquia', '867', 56.03, '2026-02-02', 'ES', 'Finalizado', '2026-01-31', '2026-03-25', NULL, '2026-03-25', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('33740', '435', '43228', 'Franquia', '11334', 107.6, NULL, 'ES', 'Validação NF Espelho', '2025-01-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-01-01'),
  ('33830', '134', '1512643', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-02-03', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('33791', '56', '118099', 'Franquia', '1743', 67.24, NULL, 'ES', 'Validação NF Espelho', '2026-02-04', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('30811', '469', '1199689', 'Franquia', '1307', 37.35, '2025-10-23', 'ES', 'Confirmação CD', '2025-10-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-10-01'),
  ('33886', '431', '284', 'Franquia', '3781', 141.96, NULL, 'ES', 'Validação NF Espelho', '2026-02-04', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('33909', '36', '395', 'Franquia', '2785', 48.56, NULL, 'ES', 'Validação NF Espelho', '2026-02-04', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('32014', '4', '389', 'Franquia', '3738', 53.8, '2025-12-02', 'ES', 'Confirmação CD', '2025-11-28', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-11-01'),
  ('34176', '565', '127269', 'Franquia', '2566', 56.03, '2026-02-18', 'PB', 'Finalizado', '2026-02-13', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('33577', '109', '379', 'Franquia', '2846', 63.51, '2026-01-29', 'ES', 'Confirmação CD', '2026-01-27', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-01-01'),
  ('15884', '35', '279', 'Franquia', '2557', 93.4, '2024-11-28', 'ES', 'Finalizado', '2024-09-03', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2024-09-01'),
  ('34233', '601', '390', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-02-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('27674', '586', '682615', 'Franquia', '1', 89.65, '2025-06-04', 'ES', 'Finalizado', '2025-06-04', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-06-01'),
  ('34279', '312', '27027', 'Franquia', '4191', 74.72, NULL, NULL, 'Aguardando NFD', '2026-02-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('30961', '4', '389', 'Franquia', '3650', 46.63, '2025-10-28', 'ES', 'Finalizado', '2025-10-24', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('33741', '4', '389', 'Franquia', '4344', 78.91, '2026-02-23', 'ES', 'Confirmação CD', '2026-01-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-01-01'),
  ('34307', '764', '1178983', 'Franquia', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2026-02-20', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34308', '441', '1166413', 'Franquia', '741', 71.74, '2026-02-23', 'ES', 'Finalizado', '2026-02-21', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34202', '137', '1698872', 'Franquia', '236', 74.72, NULL, 'ES', 'Finalizado', '2026-02-18', '2026-10-01', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('31492', '603', '1661398', 'Franquia', '60', 67.24, '2025-11-13', 'ES', 'Finalizado', '2025-11-01', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('34302', '4', '389', 'Franquia', '4348', 78.91, '2026-02-24', 'ES', 'Finalizado', '2026-02-20', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('33728', '333', '431809', 'Franquia', '1841', 74.72, '2026-02-04', 'ES', 'Finalizado', '2026-01-30', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('36545', '4', '389', 'Franquia', '4607', 50.21, '2026-05-11', 'ES', 'Solicitado Provisionamento', '2026-05-07', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('34330', '517', '1281735', 'Franquia', '1423', 85.92, '2026-02-23', 'ES', 'Aguardando Postagem', '2026-02-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('33767', '24', '240', 'Franquia', '3282', 86.08, '2026-02-06', 'ES', 'Finalizado', '2026-02-02', '2026-03-25', NULL, '2026-03-25', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34297', '840', '1551926', 'Franquia', '59', 130.68, '2026-02-20', 'PB', 'Finalizado', '2025-10-30', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('26846', '726', '8492', 'Própria', '2661', 68.15, '2026-06-01', 'ES', 'Aguardando Postagem', '2025-07-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-07-01'),
  ('34346', '754', '431847', 'Franquia', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2026-02-23', '2026-07-10', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('33847', '305', '349', 'Própria', '11326', 78.91, '2026-02-24', 'ES', 'Confirmação CD', '2026-02-03', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('34390', '482', '1696531', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-02-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('34381', '87', '293', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-02-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('31452', '452', '1517703', 'Franquia', '215', 63.51, '2025-11-13', 'ES', 'Finalizado', '2025-11-11', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('34415', '75', '237', 'Franquia', NULL, NULL, NULL, 'ES', 'Finalizado', '2026-02-24', '2026-03-04', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34373', '568', '128775', 'Franquia', '4942', 189.74, '2026-02-25', 'PB', 'Finalizado', '2026-02-25', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34109', '344', '1227936', 'Franquia', '9', 63.51, '2026-02-24', 'ES', 'Confirmação CD', '2026-02-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('34440', '475', '1560576', 'Franquia', '1712', 71.74, NULL, 'ES', 'Validação NF Espelho', '2026-02-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('34452', '590', '719334', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-02-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('34410', '325', '117470', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2025-12-04', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('29956', '452', '1517703', 'Franquia', '126', 118.8, '2025-11-24', 'ES', 'Finalizado', '2025-11-18', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('33177', '358', '1654191', 'Própria', '613', 39.45, '2026-02-23', 'ES', 'Finalizado', '2026-01-13', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('24585', '887', '968132', 'Própria', '608', 57.11, NULL, 'ES', 'Aguardando Postagem', '2025-05-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-05-01'),
  ('34475', '71', '303', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-02-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('34471', '250', '263', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-02-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('27311', '134', '1512643', 'Franquia', '1', 67.24, '2025-05-29', 'ES', 'Finalizado', '2025-07-17', '2026-07-01', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('34468', '125', '711841', 'Franquia', '779', 71.74, NULL, 'ES', 'Finalizado', '2026-02-26', '2026-03-13', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('31725', '886', '927917', 'Própria', '606', 54.48, '2026-02-02', 'ES', 'Finalizado', '2025-11-19', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('34104', '431', '284', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-02-11', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34093', '469', '1199689', 'Franquia', '1536', 67.24, '2026-03-17', 'ES', 'Confirmação CD', '2026-02-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('34505', '23', '262', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-02-27', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('26737', '103', '250', 'Franquia', '6879', 104.6, '2025-06-17', 'ES', 'Finalizado', '2025-07-04', '2026-07-01', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('34517', '480', '1594260', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-02-27', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('27185', '437', '380177', 'Franquia', '1565', 97.13, '2025-06-25', 'ES', 'Finalizado', '2025-07-15', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('34120', '520', '1404167', 'Franquia', '375', 74.72, '2026-02-16', 'ES', 'Finalizado', '2026-02-12', '2026-04-28', NULL, '2026-04-28', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34579', '830', '660753', 'Franquia', '171', 56.03, '2026-03-03', 'PB', 'Finalizado', '2026-03-02', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('34305', '4', '389', 'Franquia', '4349', 86.08, '2026-02-24', 'ES', 'Finalizado', '2026-02-20', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34380', '4', '389', 'Franquia', '4351', 71.74, '2026-02-24', 'ES', 'Confirmação CD', '2026-02-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('34595', '88', '31899', 'Franquia', '7591', 67.24, '2026-03-04', 'ES', 'Finalizado', '2026-03-03', '2026-10-01', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('34435', '793', '611932', 'Franquia', '4293', 48.56, '2026-03-02', 'ES', 'Finalizado', '2026-02-25', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('26574', '820', '643675', 'Franquia', '1133', 74.72, '2025-07-10', 'ES', 'Finalizado', '2025-07-02', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('32218', '353', '1411716', 'Franquia', '241', 93.4, '2025-12-08', 'ES', 'Finalizado', '2025-12-06', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('32306', '8', '339', 'Franquia', '240', 60.97, '2025-12-10', 'ES', 'Finalizado', '2025-12-09', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('34684', NULL, NULL, 'Franquia', '227', 67.24, NULL, 'ES', 'Validação NF Espelho', '2026-03-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('27507', '441', '1166413', 'Franquia', '442', 74.72, '2025-07-28', 'ES', 'Finalizado', '2025-07-22', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('34730', '56', '118099', 'Franquia', '1788', 63.51, NULL, 'ES', 'Validação NF Espelho', '2026-03-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('34724', '259', '1737731', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-03-06', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('30428', '131', '1292542', 'Franquia', '224', 67.24, '2025-09-24', 'ES', 'Finalizado', '2025-09-19', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-09-01'),
  ('34745', '220', '1706153', 'Franquia', '138', 71.69, '2026-03-09', 'ES', 'Finalizado', '2026-03-09', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('30048', '4', '389', 'Franquia', '2027', 53.8, '2025-09-26', 'ES', 'Finalizado', '2025-09-24', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-09-01'),
  ('31034', '36', '395', 'Franquia', '2534', 63.51, '2025-10-29', 'ES', 'Finalizado', '2025-10-28', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('31532', '620', '69287', 'Franquia', '2375', 85.92, '2025-11-28', 'ES', 'Finalizado', '2025-11-13', '2026-04-27', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('31596', '4', '389', 'Franquia', '3722', 75.32, '2025-11-18', 'ES', 'Finalizado', '2025-11-17', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('32701', '75', '237', 'Franquia', '9763', 57.39, '2025-12-18', 'ES', 'Finalizado', '2025-12-14', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('32859', '333', '431809', 'Franquia', '1712', 82.19, '2026-01-06', 'ES', 'Finalizado', '2026-01-02', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('32540', '35', '279', 'Franquia', '3738', 93.94, '2026-03-07', 'ES', 'Finalizado', '2025-12-17', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('37589', '473', '1453378', 'Franquia', '232', 85.92, '2025-10-03', 'ES', 'Finalizado', '2025-10-03', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('34756', '475', '1560576', 'Franquia', NULL, NULL, NULL, 'ES', 'Aguardando NF Espelho', '2026-03-09', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('30237', '620', '69287', 'Franquia', '2316', 85.92, '2025-10-10', 'ES', 'Finalizado', '2025-09-30', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-09-01'),
  ('32564', '89', '366', 'Franquia', '5371', 108.34, '2025-12-18', 'ES', 'Finalizado', '2025-12-18', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('34793', '895', '1645102', 'Própria', NULL, NULL, NULL, NULL, 'Emitir NFD', '2026-03-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('34839', '27', '386', 'Franquia', '11800', 125.54, '2026-03-12', 'ES', 'Confirmação CD', '2026-03-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('36443', '17', '485590', 'Própria', '8686', 53.8, '2026-05-20', 'ES', 'Solicitado Provisionamento', '2026-05-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('34863', '597', '981530', 'Franquia', '225', 63.51, NULL, 'PB', 'Validação NF Espelho', '2026-03-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('38683', '17', '485590', 'Própria', '9136', 64.56, '2026-07-10', 'ES', 'Finalizado', '2026-07-02', '2026-10-15', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('33220', '325', '117470', 'Franquia', '4721', 89.65, '2026-01-14', 'ES', 'Finalizado', '2025-12-19', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('34909', '4', '389', 'Franquia', '4402', 82.5, '2026-03-13', 'ES', 'Finalizado', '2026-03-12', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('34883', '520', '1404167', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-03-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('34871', '581', '429370', 'Franquia', '3198', 48.56, NULL, 'ES', 'Validação NF Espelho', '2026-03-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('34898', '376', '883688', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-03-12', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('32807', '603', '1661398', 'Franquia', '141', 48.56, '2025-12-30', 'ES', 'Finalizado', '2025-12-29', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('34884', '520', '1404167', 'Franquia', '422', 112.07, '2026-03-17', 'ES', 'Finalizado', '2026-03-12', '2026-07-24', NULL, '2026-07-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('36980', '131', '1292542', 'Franquia', '1243', 62.87, '2025-10-10', 'ES', 'Finalizado', '2025-10-10', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('33132', '259', '1737731', 'Franquia', '25', 43.04, '2026-01-13', 'ES', 'Finalizado', '2026-01-12', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('33244', '356', '1592844', 'Franquia', '508', 63.51, '2026-04-15', 'ES', 'Finalizado', '2026-01-15', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('34583', '431', '284', 'Franquia', '3823', 74.72, '2026-03-04', 'ES', 'Confirmação CD', '2026-03-02', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('33842', '126', '716810', 'Franquia', '2284', 82.19, '2026-01-26', 'ES', 'Finalizado', '2026-01-23', '2026-06-15', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('34584', '431', '284', 'Franquia', '3824', 85.92, '2026-03-04', 'ES', 'Confirmação CD', '2026-03-02', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('33615', '436', '109772', 'Franquia', '1353', 59.77, '2026-02-02', 'ES', 'Finalizado', '2026-01-28', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('35008', '206', '848', 'Própria', '43', 143.47, '2026-03-20', 'ES', 'Emitir Código de postagem', '2026-03-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('35007', '17', '485590', 'Própria', '8147', 78.91, '2026-03-20', 'ES', 'Confirmação CD', '2026-03-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('37831', '26', '355', 'Franquia', '10068', 89.65, '2026-06-11', 'ES', 'Finalizado', '2026-06-08', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('34603', '104', '342', 'Franquia', '4739', 100.44, '2026-03-05', 'ES', 'Confirmação CD', '2026-03-03', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('29754', '734', '680119', 'Própria', '161', 89.67, '2026-06-01', 'PB', 'Aguardando Postagem', '2025-09-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-09-01'),
  ('33841', '17', '485590', 'Própria', '7982', 78.91, '2026-02-26', 'ES', 'Confirmação CD', '2026-03-03', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('36951', '46', '726613', 'Franquia', '2103', 108.39, '2026-05-18', 'ES', 'Aguardando Postagem', '2026-05-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('32449', '87', '293', 'Franquia', '8673', 56.03, NULL, 'ES', 'Solicitado Provisionamento', '2025-12-31', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-12-01'),
  ('32644', '8', '339', 'Franquia', '249', 97.26, '2025-12-22', 'ES', 'Finalizado', '2025-12-19', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('31193', '528', '1593604', 'Franquia', '61', 70.97, '2025-10-20', 'ES', 'Finalizado', '2025-10-18', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('34976', '210', '83320', 'Franquia', '6989', 130.75, '2026-03-20', 'ES', 'Confirmação CD', '2026-03-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('30703', '631', '61952', 'Franquia', '1886', 56.03, '2025-10-21', 'ES', 'Finalizado', '2025-10-16', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('35074', '467', '1131828', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-03-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('36991', '469', '1199689', 'Franquia', '1766', 48.56, '2026-03-18', 'ES', 'Finalizado', '2026-02-13', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34180', '206', '848', 'Própria', '37', 107.61, '2026-02-26', 'ES', 'Finalizado', '2026-02-13', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('35030', '126', '716810', 'Franquia', '3860', 78.46, '2026-03-18', 'ES', 'Confirmação CD', '2026-03-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('35005', '478', '1551468', 'Franquia', '1003', 123.28, NULL, 'ES', 'Validação NF Espelho', '2026-02-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('35087', '460', '769668', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-03-23', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35179', '218', '1437775', 'Franquia', '719', 74.72, '2026-03-24', 'ES', 'Confirmação CD', '2026-03-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('33080', '206', '848', 'Própria', '52', 50.21, '2026-06-25', 'ES', 'Aguardando Postagem', '2026-01-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-01-01'),
  ('33694', '4', '389', 'Franquia', '4289', 50.21, NULL, 'ES', 'Finalizado', '2026-01-29', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('35246', '475', '1560576', 'Franquia', '1931', 39.45, '2026-03-25', 'ES', 'Confirmação CD', '2026-03-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('35183', '250', '263', 'Franquia', NULL, NULL, NULL, NULL, 'Aguardando NF Espelho', '2026-03-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('35071', '260', '1655134', 'Franquia', '227', 67.24, '2026-03-18', 'ES', 'Aguardando Postagem', '2026-03-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('30766', '435', '43228', 'Franquia', '10622', 46.63, '2025-10-23', 'ES', 'Finalizado', '2025-10-17', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('37597', '128', '781644', 'Franquia', '5623', 46.63, '2025-10-28', 'ES', 'Finalizado', '2025-10-24', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('35225', '480', '1594260', 'Franquia', '166', 71.74, NULL, 'ES', 'Validação NF Espelho', '2026-03-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('37598', '128', '781644', 'Franquia', '5622', 53.8, '2025-10-28', 'ES', 'Finalizado', '2025-10-24', '2026-06-24', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2025-10-01'),
  ('31223', '452', '1517703', 'Franquia', '203', 85.92, '2025-11-06', 'ES', 'Finalizado', '2025-11-04', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('35292', '435', '43228', 'Franquia', '11523', 57.39, '2026-03-30', 'ES', 'Confirmação CD', '2026-03-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('35257', '220', '1706153', 'Franquia', '172', 37.35, '2026-03-26', 'ES', 'Finalizado', '2026-03-25', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('31343', '553', '36580', 'Franquia', '4396', 70.97, '2025-11-07', 'ES', 'Finalizado', '2025-11-03', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('32165', '325', '117470', 'Franquia', '4390', 67.24, '2025-11-25', 'ES', 'Finalizado', '2025-11-25', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('31559', '575', '149666', 'Franquia', '2425', 78.45, '2025-11-28', 'ES', 'Finalizado', '2025-11-14', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('32793', '4', '389', 'Franquia', '4076', 50.21, '2026-01-02', 'ES', 'Finalizado', '2025-12-29', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('33994', '754', '431847', 'Franquia', '2394', 71.69, NULL, 'PB', 'Finalizado', '2026-03-18', '2026-10-15', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('34095', '473', '1453378', 'Franquia', '958', 59.77, '2026-01-09', 'ES', 'Finalizado', '2026-02-11', '2026-06-24', NULL, '2026-06-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('35665', '250', '263', 'Franquia', '10216', 78.12, NULL, 'ES', 'Validação NF Espelho', '2026-04-09', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('30468', '603', '1661398', 'Franquia', '190', 110.88, '2026-01-23', 'ES', 'Finalizado', '2026-03-19', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('32678', '358', '1654191', 'Própria', '530', 35.87, '2026-01-26', 'ES', 'Finalizado', '2025-12-22', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('33524', '134', '1512643', 'Franquia', '831', 83.16, '2026-01-27', 'ES', 'Finalizado', '2026-01-26', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('33562', '350', '1251824', 'Franquia', '741', 78.45, '2026-01-27', 'ES', 'Finalizado', '2026-01-27', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('35696', '260', '1655134', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-04-11', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('35708', '109', '379', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-04-11', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('37809', '46', '726613', 'Franquia', '2108', 108.39, '2026-06-17', 'ES', 'Finalizado', '2026-06-08', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('34251', '92', '388', 'Franquia', '10452', 68.15, '2026-02-19', 'ES', 'Finalizado', '2026-02-19', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('35766', '340', '968138', 'Franquia', '1581', 67.24, '2026-04-18', 'ES', 'Finalizado', '2026-04-14', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('33691', '4', '389', 'Franquia', '4288', 53.8, '2026-01-30', 'ES', 'Finalizado', '2026-01-29', '2026-06-16', NULL, '2026-06-12', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('34285', '125', '711841', 'Franquia', '767', 71.74, '2026-02-23', 'ES', 'Finalizado', '2026-02-20', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('29345', '620', '69287', 'Franquia', '2235', 67.24, '2025-09-01', 'ES', 'Finalizado', '2025-07-18', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('29653', '436', '109772', 'Franquia', '1093', 59.77, '2025-07-31', 'ES', 'Finalizado', '2025-09-11', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-09-01'),
  ('26698', '754', '431847', 'Franquia', '1115', 41.09, '2025-08-08', 'PB', 'Finalizado', '2025-08-08', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-08-01'),
  ('23159', '518', '1305314', 'Franquia', '1', 112.07, '2025-04-22', 'ES', 'Finalizado', '2025-07-31', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('34384', '325', '117470', 'Franquia', '4431', 93.4, '2026-02-26', 'ES', 'Finalizado', '2026-02-04', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34523', '468', '1199687', 'Franquia', '740', 64.56, '2026-03-03', 'ES', 'Finalizado', '2026-02-27', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('37199', '359', '1655155', 'Franquia', '903', 78.45, '2026-05-22', 'ES', 'Solicitar programação ressarcimento', '2026-04-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('34695', '202', '322', 'Própria', '1710', 82.5, '2026-03-17', 'ES', 'Aguardando Postagem', '2026-03-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('34446', '328', '70840', 'Própria', '4687', 82.5, '2026-03-11', 'ES', 'Aguardando Postagem', '2026-02-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('33820', '731', '92961', 'Franquia', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2025-07-29', '2026-07-11', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('33759', '850', '1482252', 'Própria', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2026-01-31', '2026-07-12', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('27833', '98', '345', 'Franquia', '9170', 63.51, '2026-07-15', 'ES', 'Finalizado', '2026-06-30', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('27792', '730', '92986', 'Própria', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2025-07-29', '2026-07-13', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2025-07-01'),
  ('34567', '830', '660753', 'Franquia', '170', 85.92, '2026-03-03', 'ES', 'Finalizado', '2026-03-02', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('37628', '124', '716831', 'Franquia', '1532', 85.92, '2026-06-03', 'ES', 'Finalizado', '2026-06-02', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('35905', '463', '897551', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-04-17', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('34632', '134', '1512643', 'Franquia', '949', 83.16, '2026-03-04', 'ES', 'Finalizado', '2026-03-04', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35892', '535', '1704894', 'Franquia', '25', 82.19, '2026-04-17', 'ES', 'Finalizado', '2026-04-17', '2026-10-01', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('36080', '220', '1706153', 'Franquia', '203', 82.19, '2026-04-28', 'ES', 'Dados Bancários', '2026-04-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('34723', '793', '611932', 'Franquia', '4338', 63.51, '2026-03-09', 'ES', 'Finalizado', '2026-03-06', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('33575', '97', '1285', 'Franquia', '5276', 37.35, '2026-01-30', 'ES', 'Finalizado', '2026-01-27', '2026-10-01', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('37629', '125', '711841', 'Franquia', '1699', 125.54, '2026-06-04', 'ES', 'Finalizado', '2026-06-02', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('34666', '558', '32233', 'Franquia', '3729', 74.72, '2026-03-09', 'ES', 'Finalizado', '2026-03-04', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('36222', '33', '286', 'Franquia', '1133', 71.74, '2026-05-04', 'ES', 'Solicitar programação ressarcimento', '2026-04-28', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('35461', '96', '1309', 'Franquia', '1562', 50.58, '2026-04-10', 'ES', 'Solicitado Provisionamento', '2026-04-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('34470', '892', '1463892', 'Própria', '1437', 63.46, '2026-03-11', 'ES', 'Finalizado', '2026-01-26', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('35318', '710', '32193', 'Franquia', '1761', 75.32, '2026-05-04', 'PB', 'Confirmação CD', '2026-03-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('34788', '133', '1482270', 'Franquia', '1470', 89.65, '2026-03-11', 'ES', 'Solicitar programação ressarcimento', '2026-03-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('34736', '64', '381', 'Franquia', '3661', 74.72, '2026-03-11', 'ES', 'Finalizado', '2026-03-07', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('39351', '133', '1482270', 'Franquia', '59', 85.92, '2026-07-27', 'ES', 'Finalizado', '2026-07-24', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('34901', '473', '1453378', 'Franquia', '1025', 82.5, '2026-03-12', 'ES', 'Finalizado', '2026-03-09', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('34893', '473', '1453378', 'Franquia', '1024', 75.32, '2026-03-12', 'ES', 'Finalizado', '2026-03-12', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('34897', '304', '358', 'Franquia', '26', 74.72, '2026-03-16', 'ES', 'Finalizado', '2026-03-12', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35101', '793', '611932', 'Franquia', '4398', 70.97, '2026-03-19', 'ES', 'Finalizado', '2026-03-13', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('33758', '209', '32207', 'Franquia', '3428', 52.3, '2026-02-04', 'ES', 'Finalizado', '2026-01-31', '2026-04-28', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-01-01'),
  ('34755', '138', '1740519', 'Franquia', '164', 74.72, '2026-03-20', 'ES', 'Finalizado', '2026-03-09', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35178', '328', '70840', 'Própria', '6052', 68.15, '2026-06-01', 'ES', 'Aguardando Postagem', '2026-03-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('36296', '213', '135652', 'Franquia', '2203', 63.51, '2026-05-04', 'ES', 'Dados Bancários', '2026-04-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('36265', '569', '1429651', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-04-29', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('31991', '87', '293', 'Franquia', '58672', 82.19, '2025-12-01', 'ES', 'Solicitar programação ressarcimento', '2025-11-28', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-11-01'),
  ('36394', '578', '149618', 'Franquia', '8110', 52.3, '2026-05-06', 'ES', 'Dados Bancários', '2026-05-04', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36318', '75', '237', 'Franquia', '10073', 78.91, '2026-05-04', 'ES', 'Aguardando NFD', '2026-04-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('26739', '134', '1512643', 'Franquia', '1', 67.24, '2025-07-15', 'ES', 'Finalizado', '2025-05-26', '2026-11-25', NULL, '2026-11-25', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-05-01'),
  ('34631', '350', '1251824', 'Franquia', '764', 71.74, '2026-03-23', 'ES', 'Finalizado', '2026-03-04', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('36321', '75', '237', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-04-30', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('26532', '83', '307', 'Franquia', '5023', 120.73, NULL, 'ES', 'Solicitar programação ressarcimento', '2026-07-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('35068', '138', '1740519', 'Franquia', '182', 118.81, '2026-03-23', 'ES', 'Finalizado', '2026-03-18', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('31757', '334', '496261', 'Franquia', '708', 59.77, '2025-11-24', 'ES', 'Dados Bancários', '2025-11-21', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-11-01'),
  ('35229', '61', '285', 'Franquia', '6802', 89.65, '2026-03-25', 'ES', 'Finalizado', '2026-03-24', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35204', '61', '285', 'Franquia', '6803', 52.3, '2026-03-25', 'ES', 'Solicitado Provisionamento', '2026-03-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('36916', '206', '848', 'Própria', '49', 71.74, '2026-05-27', 'ES', 'Solicitado Provisionamento', '2026-05-15', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36177', '218', '1437775', 'Franquia', '853', 56.03, '2026-04-28', 'ES', 'Finalizado', '2026-04-27', '2026-10-22', NULL, '2026-10-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('37061', '305', '349', 'Própria', '11858', 71.74, '2026-05-26', 'ES', 'Solicitado Provisionamento', '2026-05-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36457', '319', '87581', 'Própria', '9167', 71.74, '2026-05-20', 'ES', 'Aguardando Postagem', '2026-05-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36701', '469', '1199689', 'Franquia', '1770', 48.56, '2026-05-25', 'ES', 'Dados Bancários', '2026-05-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('35468', '102', '392', 'Própria', '8286', 96.84, '2026-05-22', 'ES', 'Aguardando Postagem', '2026-04-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('35446', '350', '1251824', 'Franquia', '695', 68.15, '2026-03-31', 'ES', 'Finalizado', '2026-03-25', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35444', '350', '1251824', 'Franquia', '705', 53.8, '2026-03-31', 'ES', 'Finalizado', '2026-03-25', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35380', '27', '386', 'Franquia', '11916', 78.91, '2026-03-31', 'ES', 'Finalizado', '2026-03-27', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35423', '134', '1512643', 'Franquia', '1055', 67.24, '2026-04-01', 'ES', 'Finalizado', '2026-03-30', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('32217', '17', '485590', 'Franquia', '239', 50.21, '2025-12-08', 'ES', 'Finalizado', '2025-12-05', '2026-10-01', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('34540', '603', '1661398', 'Franquia', '225', 82.19, '2026-04-04', 'ES', 'Finalizado', '2026-03-02', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('34417', '206', '848', 'Própria', '42', 35.87, '2026-04-09', 'ES', 'Finalizado', '2026-02-25', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('35474', '533', '1704898', 'Franquia', '3', 74.72, '2026-04-09', 'ES', 'Finalizado', '2026-04-01', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('37172', '309', '1304', 'Própria', '2219', 71.74, '2026-05-25', 'ES', 'Solicitado Provisionamento', '2026-05-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('35440', '563', '126279', 'Franquia', '3921', 123.27, '2026-04-09', 'ES', 'Finalizado', '2026-03-31', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('28804', '885', '780062', 'Própria', '753', 69.8, '2026-05-05', 'ES', 'Aguardando Postagem', '2025-08-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-08-01'),
  ('36422', '34', '344', 'Franquia', '3093', 44.83, '2026-05-07', 'ES', 'Solicitar programação ressarcimento', '2026-05-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('38497', '309', '1304', 'Própria', '2300', 82.5, '2026-06-01', 'ES', 'Solicitado Provisionamento', '2026-05-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36824', '26', '355', 'Franquia', '9916', 67.24, '2026-05-15', 'ES', 'Solicitar programação ressarcimento', '2026-05-14', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36591', '473', '1453378', 'Franquia', '1162', 71.74, '2026-05-12', 'ES', 'Solicitar programação ressarcimento', '2026-05-08', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36583', '563', '126279', 'Franquia', '4047', 74.72, '2026-05-12', 'ES', 'Dados Bancários', '2026-05-08', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36674', '379', '1228937', 'Franquia', '1049', 39.45, '2026-05-14', 'ES', 'Solicitado Provisionamento', '2026-05-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('38780', '313', '43214', 'Franquia', '7055', 85.92, '2026-07-08', 'ES', 'Finalizado', '2026-07-07', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('36689', '85', '396', 'Franquia', '3633', 82.19, '2026-05-12', 'ES', 'Aguardando Postagem', '2026-05-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36682', '821', '1178953', 'Franquia', '1135', 63.51, '2026-05-15', 'PB', 'Aguardando Postagem', '2026-05-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36668', '578', '149618', 'Franquia', '1165', 39.45, '2026-05-12', 'ES', 'Dados Bancários', '2026-05-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36638', '357', '1593559', 'Franquia', '42', 97.13, '2026-05-26', 'ES', 'Aguardando Postagem', '2026-05-09', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36725', '448', '336', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-05-12', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('35993', '319', '87581', 'Própria', '9166', 53.9, '2026-05-20', 'ES', 'Solicitado Provisionamento', '2026-04-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('36773', '250', '263', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-05-13', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('36775', '739', '1482253', 'Própria', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2026-05-13', '2026-07-14', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('35443', '344', '1227936', 'Franquia', '11', 56.03, '2026-03-31', 'ES', 'Finalizado', '2026-03-23', '2026-10-06', NULL, '2026-10-06', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('36009', '345', '1140316', 'Própria', '5554', 64.56, '2026-05-20', 'ES', 'Solicitado Provisionamento', '2026-04-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('36518', '605', '1932311', 'Franquia', '1', 74.72, '2026-05-14', 'ES', 'Finalizado', '2026-05-06', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('37064', '353', '1411716', 'Franquia', '626', 74.72, '2026-05-23', 'ES', 'Finalizado', '2026-05-20', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('34297-1', '840', '1551926', 'Franquia', '58', 102.96, '2026-02-20', 'PB', 'Confirmação CD', '2025-10-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-10-01'),
  ('35576', NULL, NULL, 'Franquia', '169', 75.32, '2026-04-10', 'ES', 'Aguardando Postagem', '2026-04-06', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('38740', '353', '1411716', 'Franquia', '742', 74.72, '2026-07-07', 'ES', 'Finalizado', '2026-07-04', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('36363', '358', '1654191', 'Própria', '984', 82.5, '2026-05-26', 'ES', 'Solicitado Provisionamento', '2026-05-02', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36930', '580', '597282', 'Franquia', '633', 70.97, '2026-05-18', 'ES', 'Solicitar programação ressarcimento', '2026-05-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('35861', '82', '21132', 'Própria', '4631', 75.32, '2026-05-20', 'ES', 'Aguardando Postagem', '2026-04-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('35934', '850', '1482252', 'Própria', '557', 60.97, '2026-05-15', 'PB', 'Finalizado', '2026-04-18', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('35936', '894', '1644402', 'Própria', '229', 126.92, '2026-05-15', 'ES', 'Aguardando Postagem', '2026-04-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('35095', '379', '1228937', 'Franquia', '7', 78.91, '2026-02-23', 'ES', 'Solicitar programação ressarcimento', '2026-03-02', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('36729', '4', '389', 'Franquia', '4632', 78.91, '2026-05-15', 'ES', 'Aguardando Postagem', '2026-05-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36220', '304', '358', 'Franquia', '30', 104.78, '2026-04-29', 'ES', 'Dados Bancários', '2026-04-28', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('37055', '250', '263', 'Franquia', '10597', 68.15, '2026-05-27', 'ES', 'Emitir Código de postagem', '2026-05-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('37353', '27', '386', 'Franquia', '12436', 78.91, '2026-05-05', 'ES', 'Dados Bancários', '2026-05-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36915', '379', '1228937', 'Franquia', '1063', 57.39, '2026-05-19', 'ES', 'Finalizado', '2026-05-15', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('37079', '630', '394', 'Franquia', '689', 56.03, '2026-05-26', 'ES', 'Validação NF Espelho', '2026-05-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('38835', '434', '27023', 'Franquia', '7831', 57.39, '2026-07-08', 'ES', 'Finalizado', '2026-07-08', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('37205', '474', '1405769', 'Franquia', '2360', 139.89, '2026-05-26', 'ES', 'Dados Bancários', '2026-05-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('37208', '446', '100412', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-05-22', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('37221', '250', '263', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-05-22', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('35506', '304', '358', 'Franquia', '29', 85.92, '2026-04-10', 'ES', 'Finalizado', '2026-04-02', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('38836', '435', '43228', 'Franquia', '12002', 39.45, '2026-07-09', 'ES', 'Finalizado', '2026-07-08', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('37057', '250', '263', 'Franquia', '10558', 78.91, '2026-05-22', 'ES', 'Aguardando NFD', '2026-05-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('37329', '54', '232', 'Franquia', NULL, NULL, NULL, 'ES', 'Aguardando NF Espelho', '2026-05-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('35684', '474', '1405769', 'Franquia', '347', 96.84, '2026-04-13', 'ES', 'Finalizado', '2026-04-10', '2026-10-06', NULL, '2026-10-06', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('35687', '474', '1405769', 'Franquia', '346', 71.74, '2026-04-13', 'ES', 'Finalizado', '2026-04-11', '2026-10-06', NULL, '2026-10-06', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('36280', '87', '293', 'Franquia', '58679', 57.39, '2026-05-04', 'ES', 'Solicitar programação ressarcimento', '2026-04-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-04-01'),
  ('36354', '474', '1405769', 'Franquia', '1928', 71.74, '2026-05-06', 'ES', 'Finalizado', '2026-05-01', '2026-10-06', NULL, '2026-10-06', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('37546', '739', '1482253', 'Própria', '42', 54.34, '2026-06-16', 'PB', 'Confirmação CD', '2026-05-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('37737', '520', '1404167', 'Franquia', '680', 145.7, '2026-06-16', 'ES', 'Dados Bancários', '2026-05-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36501', '474', '1405769', 'Franquia', '2172', 64.56, '2026-05-08', 'ES', 'Finalizado', '2026-05-06', '2026-10-06', NULL, '2026-10-06', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('35679', '620', '69287', 'Franquia', '2602', 85.92, '2026-04-13', 'ES', 'Finalizado', '2026-04-10', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('34882', '26', '355', 'Franquia', '9504', 48.56, '2026-04-13', 'ES', 'Finalizado', '2026-03-12', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('31351', '353', '1411716', 'Franquia', '184', 48.56, '2025-11-11', 'ES', 'Finalizado', '2025-11-07', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('35182', '131', '1292542', 'Franquia', '2122', 67.24, '2026-04-14', 'ES', 'Finalizado', '2026-04-14', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('35757', '533', '1704898', 'Franquia', '4', 82.19, '2026-04-16', 'ES', 'Finalizado', '2026-04-14', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('35916', '793', '611932', 'Franquia', '4565', 85.92, '2026-04-17', 'ES', 'Finalizado', '2026-04-09', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('38416', '578', '149618', 'Franquia', '8499', 102.96, '2026-06-02', 'ES', 'Solicitar programação ressarcimento', '2026-06-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('36787', '480', '1594260', 'Franquia', '53', 93.26, '2026-06-18', 'ES', 'Finalizado', '2026-05-13', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('32558', '124', '716831', 'Franquia', '535', 89.65, '2026-01-09', 'ES', 'Confirmação CD', '2025-12-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-12-01'),
  ('36467', '305', '349', 'Própria', '11863', 68.15, '2026-05-26', 'ES', 'Aguardando Postagem', '2026-05-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('37678', '250', '263', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-06-02', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('37778', '800', '271', 'Franquia', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2026-06-06', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('36913', '4', '389', 'Franquia', '4784', 53.8, '2026-06-17', 'ES', 'Confirmação CD', '2026-05-15', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('35835', '553', '36580', 'Franquia', '6758', 75.32, '2026-04-20', 'ES', 'Finalizado', '2026-04-16', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('37757', '128', '781644', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-06-05', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('36953', '467', '1131828', 'Franquia', '1169', 74.72, '2026-05-19', 'ES', 'Solicitar programação ressarcimento', '2026-05-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('32450', '33', '286', 'Franquia', '1034', 71.74, '2025-12-26', 'ES', 'Confirmação CD', '2026-12-15', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-12-01'),
  ('37015', '605', '1932311', 'Franquia', '2', 119.54, '2026-05-19', 'ES', 'Dados Bancários', '2026-05-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('28042', '729', '83327', 'Própria', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2025-08-02', '2026-07-15', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2025-08-01'),
  ('37889', '71', '303', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-06-08', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('35966', '830', '660753', 'Franquia', '187', 71.74, '2026-04-20', 'ES', 'Finalizado', '2026-04-16', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('34842', '509', '1470426', 'Franquia', '35', 56.03, '2026-05-15', 'ES', 'Finalizado', '2026-03-11', '2026-10-06', NULL, '2026-10-06', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('35523', '210', '83320', 'Franquia', '7147', 83.17, '2026-04-30', 'ES', 'Finalizado', '2026-04-06', '2026-07-22', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('28318', '380', '1405764', 'Franquia', '71', 158.4, '2025-11-12', 'ES', 'Finalizado', '2025-08-05', '2026-10-01', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2025-08-01'),
  ('32228', '4', '389', 'Franquia', '3810', 57.39, '2025-12-09', 'ES', 'Finalizado', '2025-12-06', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('35575', '319', '87581', 'Própria', '9118', 46.63, '2026-05-05', 'ES', 'Finalizado', '2026-04-06', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('36453', '509', '1470426', 'Franquia', '44', 37.35, '2026-05-08', 'ES', 'Finalizado', '2026-05-05', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('28675', '518', '1305314', 'Franquia', '18', 85.92, NULL, 'ES', 'Finalizado', '2025-08-14', '2026-11-25', NULL, '2026-11-25', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-08-01'),
  ('36074', '138', '1740519', 'Franquia', '69', 112.07, '2026-05-15', 'ES', 'Finalizado', '2026-04-22', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-04-01'),
  ('37984', '578', '149618', 'Franquia', '8476', 72.26, '2026-06-16', 'ES', 'Solicitar programação ressarcimento', '2026-06-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('32844', '325', '117470', 'Franquia', '4430', 74.72, NULL, 'ES', 'Finalizado', '2025-12-30', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('33974', '4', '389', 'Franquia', '4323', 68.15, '2026-02-10', 'ES', 'Finalizado', '2026-02-05', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34301', '4', '389', 'Franquia', '4350', 57.39, NULL, 'ES', 'Finalizado', '2026-02-20', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('34463', '794', '643527', 'Franquia', '2063', 85.92, NULL, 'PB', 'Finalizado', '2026-02-25', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-02-01'),
  ('28819', '584', '581330', 'Franquia', '1299', 85.92, NULL, 'ES', 'Solicitado Provisionamento', '2026-06-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('36756', '518', '1305314', 'Franquia', '1', 110.95, '2026-04-22', 'ES', 'Finalizado', '2026-06-06', '2026-09-23', NULL, '2026-04-24', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('37472', '347', '1210380', 'Franquia', '3138', 75.32, '2026-06-02', 'ES', 'Dados Bancários', '2026-05-28', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('37727', '207', '32035', 'Franquia', '6247', 139.89, '2026-06-03', 'ES', 'Solicitar programação ressarcimento', '2026-05-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('38042', '71', '303', 'Franquia', '528', 107.6, '2026-06-16', 'ES', 'Aguardando Postagem', '2026-06-13', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('37726', '350', '1251824', 'Franquia', '1218', 177.37, '2026-06-01', 'ES', 'Dados Bancários', '2026-05-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('38082', '33', '286', 'Franquia', '1148', 86.08, '2026-06-16', 'ES', 'Solicitar programação ressarcimento', '2026-06-15', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('37229', '729', '83327', 'Própria', '4892', 39.45, '2026-06-15', 'ES', 'Aguardando Postagem', '2026-05-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('25182', '71', '303', 'Franquia', '490', 71.74, '2025-06-04', 'ES', 'Finalizado', '2025-06-03', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-06-01'),
  ('36765', '528', '1593604', 'Franquia', '592', 59.77, '2026-05-14', 'ES', 'Finalizado', '2026-05-13', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('37518', '4', '389', 'Franquia', '4796', 82.5, '2026-06-18', 'ES', 'Dados Bancários', '2026-05-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('37779', '309', '1304', 'Própria', '2293', 71.74, '2026-06-25', 'ES', 'Aguardando Postagem', '2026-06-06', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('37942', '420', '1802318', 'Própria', '186', 148.5, '2026-07-01', 'ES', 'Aguardando Postagem', '2026-06-10', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38212', '149', '2032607', 'Franquia', '4', 82.19, '2026-06-23', 'ES', 'Solicitar programação ressarcimento', '2026-06-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38283', '448', '336', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-06-22', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('38004', '551', '1284', 'Franquia', '3071', 74.72, '2026-06-15', 'ES', 'Dados Bancários', '2026-06-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38032', '325', '117470', 'Franquia', '5366', 56.03, '2026-06-18', 'ES', 'Dados Bancários', '2026-06-13', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38301', '701', '1348', 'Franquia', NULL, NULL, NULL, 'PB', 'Sem retorno (Finalizado)', '2026-06-22', '2026-07-10', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('38040', '71', '303', 'Franquia', '527', 35.87, '2026-06-16', 'ES', 'Confirmação CD', '2026-06-13', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38349', '435', '43228', 'Franquia', '12399', 71.74, NULL, 'ES', 'Emitir Código de postagem', '2026-06-23', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('38159', '568', '128775', 'Franquia', '6178', 53.8, '2026-06-17', 'PB', 'Confirmação CD', '2026-06-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('35427', '530', '1746543', 'Franquia', '12', 85.92, '2026-04-29', 'PB', 'Finalizado', '2026-03-30', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('38193', '895', '1645102', 'Própria', '438', 57.11, '2026-06-29', 'ES', 'Aguardando Postagem', '2026-06-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38460', '568', '128775', 'Franquia', '6259', 39.45, '2026-06-26', 'PB', 'Validação NF Espelho', '2026-06-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38256', '474', '1405769', 'Franquia', '2538', 71.74, '2026-06-23', 'ES', 'Aguardando Postagem', '2026-06-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38284', '46', '726613', 'Franquia', '2194', 44.83, '2026-06-24', 'ES', 'Solicitar programação ressarcimento', '2026-06-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38565', '448', '336', 'Franquia', NULL, NULL, NULL, 'ES', 'Sem retorno (Finalizado)', '2026-06-30', '2026-07-09', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('38584', '520', '1404167', 'Franquia', '623', 70.97, '2026-07-04', 'ES', 'Confirmação CD', '2026-06-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38287', '620', '69287', 'Franquia', '2708', 59.77, '2026-06-24', 'ES', 'Solicitar programação ressarcimento', '2026-06-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38306', '304', '358', 'Franquia', '35', 123.27, '2026-06-24', 'ES', 'Confirmação CD', '2026-06-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38275', '895', '1645102', 'Própria', '439', 95.19, '2026-06-29', 'ES', 'Aguardando Postagem', '2026-06-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38344', '80', '354', 'Própria', '59173', 185.62, '2026-06-29', 'ES', 'Aguardando Postagem', '2026-06-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('31721', '46', '726613', 'Franquia', '1664', 56.03, NULL, 'ES', 'Aguardando Postagem', '2026-06-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38403', '218', '1437775', 'Franquia', '1061', 115.81, '2026-06-26', 'ES', 'Confirmação CD', '2026-06-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38424', '48', '272', 'Franquia', '11079', 71.74, '2026-06-26', 'ES', 'Solicitar programação ressarcimento', '2026-06-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('37166', '534', '1730077', 'Franquia', '1', 74.72, '2026-05-22', 'PB', 'Finalizado', '2026-05-22', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('37781', '739', '1482253', 'Própria', '44', 131.88, '2026-06-29', 'PB', 'Aguardando Postagem', '2026-06-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38425', '579', '397103', 'Franquia', '2134', 56.03, '2026-06-29', 'PB', 'Finalizado', '2026-06-25', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('38637', '892', '1463892', 'Própria', '1795', 111.06, '2026-07-02', 'ES', 'Dados Bancários', '2026-07-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('38791', '379', '1228937', 'Franquia', '1205', 60.97, '2026-07-09', 'ES', 'Aguardando NFD', '2026-07-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('38815', '250', '263', 'Franquia', NULL, NULL, NULL, 'ES', 'Validação NF Espelho', '2026-07-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('35150', '580', '597282', 'Franquia', '570', 48.56, '2026-03-24', 'ES', 'Confirmação CD', '2026-02-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-02-01'),
  ('39220', '585', '584010', 'Franquia', '1340', 48.56, '2026-07-23', 'ES', 'Finalizado', '2026-07-21', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('37425', '620', '69287', 'Franquia', '2677', 78.45, '2026-05-29', 'ES', 'Finalizado', '2026-05-28', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('39491', '620', '69287', 'Franquia', '2750', 85.92, '2026-08-03', 'ES', 'Finalizado', '2026-07-30', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('38816', '71', '303', 'Franquia', '532', 71.74, '2026-07-08', 'ES', 'Validação NF Espelho', '2026-07-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('38817', '509', '1470426', 'Franquia', '48', 85.92, '2026-07-08', 'ES', 'Dados Bancários', '2026-07-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('38917', '358', '1654191', 'Própria', '1191', 121.95, NULL, 'ES', 'Solicitar programação ressarcimento', '2026-07-10', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('38724', '113', '235', 'Franquia', '7196', 108.39, '2026-09-23', 'ES', 'Confirmação CD', '2026-07-03', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('38547', '379', '1228937', 'Franquia', '1206', 86.08, '2026-07-09', 'ES', 'Confirmação CD', '2026-06-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38221', '379', '1228937', 'Franquia', '1207', 64.56, '2026-07-09', 'ES', 'Confirmação CD', '2026-06-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-06-01'),
  ('38896', '510', '1228942', 'Franquia', '1587', 56.03, '2026-07-09', 'ES', 'Confirmação CD', '2026-07-09', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('32821', '507', '1155148', 'Franquia', '581', 79.2, '2025-10-20', 'PB', 'Solicitado Provisionamento', '2025-12-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-12-01'),
  ('31760', '754', '431847', 'Franquia', '1285', 63.51, '2025-11-11', 'PB', 'Finalizado', '2025-11-21', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('31731', '568', '128775', 'Franquia', '4056', 104.6, '2025-12-21', 'PB', 'Finalizado', '2025-11-20', '2026-07-22', NULL, '2026-07-22', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-11-01'),
  ('38813', '805', '1405762', 'Franquia', '307', 231.62, '2026-07-10', 'PB', 'Confirmação CD', '2026-07-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('31689', '309', '1304', 'Própria', '2325', 71.74, '2026-07-13', 'ES', 'Aguardando Postagem', '2025-11-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-11-01'),
  ('39283', '254', '1128915', 'Franquia', '705', 68.15, '2026-07-15', 'ES', 'Confirmação CD', '2026-07-13', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('31092', '472', '1243674', 'Franquia', '402', 70.97, '2025-10-31', 'ES', 'Confirmação CD', '2025-10-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2025-10-01'),
  ('39108', '379', '1228937', 'Franquia', NULL, NULL, NULL, 'ES', 'Validação NF Espelho', '2026-07-08', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39065', '569', '1429651', 'Franquia', '86', 130.75, '2026-07-20', 'ES', 'Dados Bancários', '2026-07-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39170', '896', '1905468', 'Franquia', NULL, NULL, NULL, 'PB', 'Emitir NFD', '2026-07-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('38973', '894', '1644402', 'Própria', '304', 53.94, '2026-07-21', 'ES', 'Aguardando Postagem', '2026-07-13', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39074', '7', '288', 'Franquia', '1348', 89.65, '2026-07-16', 'ES', 'Solicitar programação ressarcimento', '2026-07-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39218', '554', '27014', 'Franquia', '3442', 89.65, '2026-07-22', 'ES', 'Confirmação CD', '2026-07-21', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39221', '475', '1560576', 'Franquia', '2019', 71.74, '2026-07-22', 'ES', 'Emitir Código de postagem', '2026-07-21', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('30109', '754', '431847', 'Franquia', '1186', 37.35, '2025-09-25', 'ES', 'Finalizado', '2025-09-17', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-09-01'),
  ('39303', '305', '349', 'Própria', '12251', 71.74, '2026-07-27', 'ES', 'Aguardando Postagem', '2026-07-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39331', '850', '1482252', 'Própria', '622', 53.8, '2026-07-28', 'PB', 'Confirmação CD', '2026-07-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('33040', '754', '431847', 'Franquia', '1389', 70.97, '2025-12-16', 'PB', 'Finalizado', '2025-12-16', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-12-01'),
  ('39116', '362', '1931562', 'Franquia', '6', 93.94, '2026-07-23', 'ES', 'Dados Bancários', '2026-07-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39458', '702', '1088021', 'Franquia', NULL, NULL, NULL, 'PB', 'Aguardando NF Espelho', '2026-07-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39460', '702', '1088021', 'Franquia', NULL, NULL, NULL, 'PB', 'Aguardando NF Espelho', '2026-07-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39239', '24', '240', 'Franquia', '3611', 82.5, '2026-07-23', 'ES', 'Solicitar programação ressarcimento', '2026-07-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('26302', '792', '462626', 'Franquia', '2863', 81.37, NULL, 'ES', 'Finalizado', '2025-06-13', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2025-06-01'),
  ('39389', '1', '375', 'Franquia', '16161', 78.45, '2026-07-30', 'ES', 'Aguardando Postagem', '2026-07-27', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39292', '551', '1284', 'Franquia', '3073', 70.97, '2026-07-30', 'ES', 'Confirmação CD', '2026-07-23', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39354', '881', '44132', 'Própria', '6935', 63.46, '2026-08-04', 'ES', 'Aguardando Postagem', '2026-07-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('35040', '793', '611932', 'Franquia', '4397', 141.96, '2026-03-19', 'ES', 'Finalizado', '2026-03-17', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-03-01'),
  ('39367', '379', '1228937', 'Franquia', '1298', 138.81, '2026-07-30', 'ES', 'Confirmação CD', '2026-07-27', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39515', '480', '1594260', 'Franquia', '311', 71.74, '2026-07-31', 'ES', 'Dados Bancários', '2026-07-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39575', '379', '1228937', 'Franquia', '1317', 64.56, '2026-08-03', 'ES', 'Dados Bancários', '2026-08-03', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39531', '347', '1210380', 'Franquia', '3430', 78.91, '2026-08-04', 'ES', 'Dados Bancários', '2026-07-31', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39559', '729', '83327', 'Própria', '5118', 39.45, '2026-08-05', 'ES', 'Aguardando Postagem', '2026-08-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39678', '331', '397013', 'Franquia', '2897', 67.24, '2026-09-24', 'ES', 'Dados Bancários', '2026-08-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39713', '435', '43228', 'Franquia', '12099', 68.15, '2026-08-13', 'ES', 'Confirmação CD', '2026-08-06', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39752', '860', '1715134', 'Franquia', NULL, NULL, NULL, 'PB', 'Aguardando NFD', '2026-08-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39540', '4', '389', 'Franquia', '4930', 71.74, '2026-08-05', 'ES', 'Confirmação CD', '2026-07-31', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('39756', '4', '389', 'Franquia', '4958', 78.91, NULL, 'ES', 'Confirmação CD', '2026-08-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39758', '558', '32233', 'Franquia', '4109', 93.94, '2026-08-12', 'ES', 'Aguardando Postagem', '2026-08-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39937', '892', '1463892', 'Própria', '2004', 63.46, '2026-08-11', 'ES', 'Aguardando Postagem', '2026-08-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39487', '850', '1482252', 'Própria', '651', 60.97, '2026-08-31', 'PB', 'Aguardando Postagem', '2026-07-30', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('35171', '805', '1405762', 'Franquia', '159', 74.72, '2026-03-13', 'PB', 'Confirmação CD', '2026-03-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-03-01'),
  ('36840', '805', '1405762', 'Franquia', '227', 89.65, '2026-05-15', 'PB', 'Finalizado', '2026-05-14', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-05-01'),
  ('39716', '556', '40649', 'Franquia', '5343', 97.13, '2026-08-07', 'ES', 'Confirmação CD', '2026-08-06', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39762', '894', '1644402', 'Própria', '327', 72.97, '2026-08-14', 'ES', 'Aguardando Postagem', '2026-08-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39764', '304', '358', 'Franquia', '39', 48.56, '2026-09-01', 'ES', 'Solicitar programação ressarcimento', '2026-08-07', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39813', '22', '391', 'Franquia', '8063', 89.65, NULL, 'ES', 'Confirmação CD', '2026-08-10', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39838', '4', '389', 'Franquia', '4963', 35.87, NULL, 'ES', 'Emitir Código de postagem', '2026-08-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39846', '347', '1210380', 'Franquia', '3463', 189.74, '2026-09-24', 'ES', 'Aguardando Postagem', '2026-08-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40659', '473', '1453378', 'Franquia', '1453', 138.81, '2026-09-10', 'ES', 'Dados Bancários', '2026-09-02', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'fo2067747', 'Sim', '2026-09-01'),
  ('39907', '556', '40649', 'Franquia', '5376', 82.19, '2026-08-20', 'ES', 'Confirmação CD', '2026-08-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39963', '473', '1453378', 'Franquia', '1410', 46.63, '2026-08-20', 'ES', 'Dados Bancários', '2026-08-14', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40870', '473', '1453378', 'Franquia', '1483', 35.87, '2026-09-21', 'ES', 'Validação NF Espelho', '2026-09-09', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('39877', '794', '643527', 'Franquia', '3043', 41.09, '2026-08-12', 'PB', 'Confirmação CD', '2026-08-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39920', '416', '70831', 'Franquia', NULL, NULL, NULL, 'ES', 'Validação NF Espelho', '2026-08-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39987', '7', '288', 'Franquia', '1198', 74.72, NULL, 'ES', 'Emitir Código de postagem', '2026-08-14', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('39993', '379', '1228937', 'Franquia', '1384', 53.8, NULL, 'ES', 'Emitir Código de postagem', '2026-08-14', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('41415', '359', '1655155', 'Franquia', NULL, NULL, NULL, 'ES', 'Aguardando NFD', '2026-09-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('38197', '892', '1463892', 'Própria', '1793', 79.32, '2026-07-01', 'ES', 'Finalizado', '2026-06-18', '2026-10-15', NULL, '2026-10-15', NULL, 'Pago', 'Finalizado', NULL, NULL, '2026-06-01'),
  ('42030', '885', '780062', 'Própria', '785', 79.32, NULL, 'ES', 'Aguardando Postagem', '2026-09-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('38974', '894', '1644402', 'Própria', '301', 41.24, '2026-07-17', 'ES', 'Finalizado', '2026-07-13', '2026-10-15', NULL, NULL, NULL, 'Não Pago', 'Finalizado', NULL, NULL, '2026-07-01'),
  ('40874', '763', '719336', 'Franquia', '4659', 138.81, NULL, 'ES', 'Emitir Código de postagem', '2026-09-09', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'Fo2085718', 'Sim', '2026-09-01'),
  ('40999', '341', '1006659', 'Franquia', '1794', NULL, NULL, 'ES', 'Validação NF Espelho', '2026-09-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'Sim', '2026-09-01'),
  ('41719', '570', '130077', 'Franquia', '1808', 70.97, NULL, 'ES', 'Emitir Código de postagem', '2026-09-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('40760', '892', '1463892', 'Própria', '2303', 60.28, NULL, 'ES', 'Aguardando Postagem', '2026-09-04', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('40917', '572', '143105', 'Franquia', '2181', 59.77, NULL, 'ES', 'Emitir Código de postagem', '2026-09-10', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('41003', '1', '375', 'Franquia', NULL, NULL, NULL, 'ES', 'Validação NF Espelho', '2026-09-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'fo2096762', 'SIM', '2026-09-01'),
  ('41009', '359', '1655155', 'Franquia', NULL, NULL, NULL, 'ES', 'Aguardando NF Espelho', '2026-09-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'f02078954', 'SIM', '2026-09-01'),
  ('41016', '261', '2124880', 'Franquia', '1', 67.24, NULL, 'ES', 'Aguardando NFD', '2026-09-14', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('41087', '540', '1870890', 'Franquia', '432', 172.17, NULL, 'PB', 'Emitir Código de postagem', '2026-09-15', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('41151', '347', '1210380', 'Franquia', '3607', 71.74, NULL, 'ES', 'Aguardando NFD', '2026-09-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'F02088705', 'SIM', '2026-09-01'),
  ('41196', '261', '2124880', 'Franquia', '2', 67.24, NULL, 'ES', 'Confirmação CD', '2026-09-14', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('41212', '210', '83320', 'Franquia', '2374', 74.72, NULL, 'ES', 'Emitir Código de postagem', '2026-09-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('41287', '206', '848', 'Franquia', '833', 137.29, NULL, 'ES', 'Emitir Código de postagem', '2026-09-21', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('41319', '500', '1088028', 'Franquia', '1592', 85.92, NULL, 'PB', 'Código postagem solicitado', '2026-09-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, 'NÃO', '2026-09-01'),
  ('41467', '222', '1920949', 'Franquia', '4', 74.72, NULL, 'ES', 'Emitir Código de postagem', '2026-09-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('41469', NULL, NULL, 'Franquia', NULL, NULL, NULL, 'PB', 'Aguardando NF Espelho', '2026-09-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('41626', '315', '57508', 'Franquia', '2767', NULL, NULL, 'ES', 'Validação NF Espelho', '2026-09-28', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('40004', '441', '1166413', 'Franquia', '1519', 60.97, NULL, 'ES', 'Aguardando NF Espelho', '2026-08-15', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40043', '881', '44132', 'Própria', NULL, NULL, NULL, 'ES', 'Emitir Código de postagem', NULL, NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, NULL),
  ('40090', '437', '380177', 'Franquia', '2525', 63.51, NULL, 'ES', 'Emitir Código de postagem', '2026-08-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40099', '553', '36580', 'Franquia', '10', 82.19, NULL, 'ES', 'Validação NF Espelho', '2026-08-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40130', '553', '36580', 'Franquia', '395', 74.72, NULL, 'ES', 'Emitir Código de postagem', '2026-08-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40287', '379', '1228937', 'Franquia', '1443', 71.74, NULL, 'ES', 'Emitir Código de postagem', '2026-08-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40310', '892', '1463892', 'Própria', '2300', 31.73, NULL, 'ES', 'Solicitar programação ressarcimento', '2026-08-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40312', '71', '303', 'Franquia', '536', 89.67, NULL, 'ES', 'Validação NF Espelho', '2026-08-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('41088', '127', '800310', 'Franquia', '5259', 78.91, NULL, 'ES', 'Validação NF Espelho', '2026-09-15', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('40401', '7', '288', 'Franquia', '1199', 70.97, NULL, 'ES', 'Confirmação CD', '2026-08-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40425', '75', '237', 'Franquia', '10252', 78.91, NULL, 'ES', 'Dados Bancários', '2026-08-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('44018', '526', '1575950', 'Franquia', '621', 70.26, NULL, 'ES', 'Validação NF Espelho', '2026-08-27', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40477', '323', '103933', 'Franquia', '5543', 238.45, NULL, 'ES', 'Validação NF Espelho', '2026-08-27', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('41270', '338', '938020', 'Franquia', '94', 70.97, NULL, 'ES', 'Aguardando Postagem', '2026-08-27', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('40639', '821', '1178953', 'Franquia', '1445', 63.51, NULL, 'PB', 'Emitir Código de postagem', '2026-09-01', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('41027', '353', '1411716', 'Franquia', '911', 63.51, NULL, 'ES', 'Emitir Código de postagem', '2026-09-14', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('39212', '739', '1482253', 'Própria', NULL, NULL, NULL, 'PB', 'Emitir NFD', '2026-07-21', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-07-01'),
  ('42492', '739', '1482253', 'Própria', '64', 39.45, NULL, 'PB', 'Emitir Código de postagem', '2026-10-13', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-10-01'),
  ('42713', '319', '87581', 'Franquia', '9527', 68.15, NULL, 'ES', 'Emitir Código de postagem', '2026-10-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-10-01'),
  ('43320', '881', '44132', 'Própria', NULL, NULL, NULL, 'ES', 'Emitir NFD', '2026-10-31', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-10-01'),
  ('40391', '226', '2109718', 'Franquia', '1', 59.77, NULL, 'ES', 'Emitir Código de postagem', '2026-08-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-08-01'),
  ('42063', '134', '1512643', 'Franquia', '9559', 74.72, NULL, 'ES', 'Validação NF Espelho', '2026-10-05', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-10-01'),
  ('37107', '435', '43228', 'Franquia', '11786', 78.91, NULL, 'ES', 'Solicitar programação ressarcimento', '2026-05-21', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('43345', '929', '2174702', 'Franquia', '1', 100.86, NULL, 'ES', 'Validação NF Espelho', '2026-05-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('42387', '222', '1920949', 'Franquia', '104', 78.45, NULL, 'ES', 'Emitir Código de postagem', '2026-10-11', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-10-01'),
  ('41701', '89', '366', 'Franquia', '5632', 74.72, NULL, 'ES', 'Emitir Código de postagem', '2026-09-29', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('42228', '4', '389', 'Franquia', '5253', 78.91, NULL, 'ES', 'Validação NF Espelho', NULL, NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, NULL),
  ('42380', '340', '968138', 'Franquia', '2058', 41.09, NULL, 'ES', 'Emitir Código de postagem', '2026-10-10', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-10-01'),
  ('41335', '894', '1644402', 'Própria', '375', 57.11, NULL, 'TO', 'Emitir Código de postagem', '2026-09-22', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-09-01'),
  ('42719', '887', '968132', 'Própria', '911', 38.08, NULL, 'ES', 'Emitir Código de postagem', '2026-10-17', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-10-01'),
  ('43838', '206', '848', 'Própria', '68', 53.79, NULL, 'ES', 'Emitir Código de postagem', '2026-11-16', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-11-01'),
  ('41987', '894', '1644402', 'Própria', '422', 60.28, NULL, 'ES', 'Emitir Código de postagem', '2026-10-03', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-10-01'),
  ('44038', '468', '1199687', 'Franquia', NULL, NULL, NULL, 'ES', 'Aguardando NF Espelho', '2026-11-19', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'fo2105884', NULL, '2026-11-01'),
  ('44051', '547', '1982531', 'Franquia', NULL, NULL, NULL, 'ES', 'Enviar Modelo NF Espelho', '2026-11-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'f02101369', NULL, '2026-11-01'),
  ('44069', '250', '263', 'Franquia', NULL, NULL, NULL, 'ES', 'Enviar Modelo NF Espelho', '2026-11-21', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'f02897819', NULL, '2026-11-01'),
  ('44132', '578', '149618', 'Franquia', NULL, NULL, NULL, 'ES', 'Enviar Modelo NF Espelho', '2026-11-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'fo210834', NULL, '2026-11-01'),
  ('44137', '507', '1155148', 'Franquia', NULL, NULL, NULL, 'ES', 'Enviar Modelo NF Espelho', '2026-11-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'fo2061964', NULL, '2026-11-01'),
  ('44139', '467', '1131828', 'Franquia', NULL, NULL, NULL, 'ES', 'Enviar Modelo NF Espelho', '2026-11-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'fo2104318', NULL, '2026-11-01'),
  ('44176', '259', '1737731', 'Franquia', NULL, NULL, NULL, 'TO', 'Enviar Modelo NF Espelho', '2026-11-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-11-01'),
  ('44245', '529', '1593600', 'Franquia', NULL, NULL, NULL, 'ES', 'Enviar Modelo NF Espelho', '2026-11-24', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'fo2107939', NULL, '2026-11-01'),
  ('43994', '17', '485590', 'Própria', '10284', 35.87, NULL, 'ES', 'Emitir Código de postagem', '2026-11-18', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-11-01'),
  ('44259', '886', '927917', 'Própria', NULL, NULL, NULL, 'ES', 'Emitir NFD', '2026-11-25', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', 'fo2106208', NULL, '2026-11-01'),
  ('44350', '65', '387', 'Franquia', NULL, NULL, NULL, 'ES', 'Enviar Modelo NF Espelho', '2026-11-26', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-11-01'),
  ('33932', '80', '354', 'Própria', '59019', 78.91, '2026-05-22', 'ES', 'Confirmação CD', '2026-05-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36718', '483', '1669045', 'Própria', '69', 78.91, '2026-05-22', 'ES', 'Confirmação CD', '2026-05-12', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('36842', '82', '21132', 'Própria', '4634', 78.91, '2026-05-25', 'ES', 'Aguardando Postagem', '2026-05-14', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01'),
  ('37066', '346', '1183012', 'Própria', NULL, NULL, NULL, 'ES', 'Emitir NFD', '2026-05-20', NULL, NULL, NULL, NULL, 'Não Pago', 'Em Aberto', NULL, NULL, '2026-05-01')
ON CONFLICT (chamado) DO UPDATE SET
  loja = EXCLUDED.loja,
  parceiro = COALESCE(EXCLUDED.parceiro, public.chamados_gato.parceiro),
  tipo = EXCLUDED.tipo,
  nf = COALESCE(EXCLUDED.nf, public.chamados_gato.nf),
  valor = COALESCE(EXCLUDED.valor, public.chamados_gato.valor),
  dt_fat = COALESCE(EXCLUDED.dt_fat, public.chamados_gato.dt_fat),
  cd = COALESCE(EXCLUDED.cd, public.chamados_gato.cd),
  situacao = COALESCE(EXCLUDED.situacao, public.chamados_gato.situacao),
  dt_abertura = COALESCE(EXCLUDED.dt_abertura, public.chamados_gato.dt_abertura),
  dt_finalizacao = COALESCE(EXCLUDED.dt_finalizacao, public.chamados_gato.dt_finalizacao),
  dt_programacao_pagamento = COALESCE(EXCLUDED.dt_programacao_pagamento, public.chamados_gato.dt_programacao_pagamento),
  dt_pagamento = COALESCE(EXCLUDED.dt_pagamento, public.chamados_gato.dt_pagamento),
  status_pagamento = COALESCE(EXCLUDED.status_pagamento, public.chamados_gato.status_pagamento),
  status_chamado = COALESCE(EXCLUDED.status_chamado, public.chamados_gato.status_chamado),
  codigo_postagem = COALESCE(EXCLUDED.codigo_postagem, public.chamados_gato.codigo_postagem),
  etiqueta_original = COALESCE(EXCLUDED.etiqueta_original, public.chamados_gato.etiqueta_original),
  periodo = COALESCE(EXCLUDED.periodo, public.chamados_gato.periodo);

-- =========================================================================
-- INSERÇÃO DAS REFERÊNCIAS DOS CHAMADOS (10 REGISTROS)
-- =========================================================================

INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'C596MN012', NULL, 1
FROM public.chamados_gato
WHERE chamado = '34909'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('C596MN012', '')
      AND COALESCE(r.tamanho, '') = COALESCE(NULL, '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'S606MB881', '33', 1
FROM public.chamados_gato
WHERE chamado = '38780'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('S606MB881', '')
      AND COALESCE(r.tamanho, '') = COALESCE('33', '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'S596NK120', '38', 1
FROM public.chamados_gato
WHERE chamado = '38740'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('S596NK120', '')
      AND COALESCE(r.tamanho, '') = COALESCE('38', '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'S575U1881', '35', 1
FROM public.chamados_gato
WHERE chamado = '38835'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('S575U1881', '')
      AND COALESCE(r.tamanho, '') = COALESCE('35', '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'S586G6724', '40', 1
FROM public.chamados_gato
WHERE chamado = '38836'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('S586G6724', '')
      AND COALESCE(r.tamanho, '') = COALESCE('40', '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'S575RF170', NULL, 1
FROM public.chamados_gato
WHERE chamado = '32228'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('S575RF170', '')
      AND COALESCE(r.tamanho, '') = COALESCE(NULL, '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'T565FE045', NULL, 1
FROM public.chamados_gato
WHERE chamado = '33974'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('T565FE045', '')
      AND COALESCE(r.tamanho, '') = COALESCE(NULL, '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'S575QZ002', '39', 1
FROM public.chamados_gato
WHERE chamado = '38896'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('S575QZ002', '')
      AND COALESCE(r.tamanho, '') = COALESCE('39', '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'S606US012', NULL, 1
FROM public.chamados_gato
WHERE chamado = '39458'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('S606US012', '')
      AND COALESCE(r.tamanho, '') = COALESCE(NULL, '')
  );
INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, 'S5863J002', NULL, 1
FROM public.chamados_gato
WHERE chamado = '39460'
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE('S5863J002', '')
      AND COALESCE(r.tamanho, '') = COALESCE(NULL, '')
  );
