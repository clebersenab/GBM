#!/usr/bin/env bash
# Copia o banco de produção (Neon) para o banco local, para testar com os livros de verdade.
#
#   PROD_DATABASE_URL='postgresql://...neon.tech/...' bash scripts/copiar-producao.sh
#
# - Só LÊ a produção (pg_dump e uma consulta); nada é gravado lá.
# - Os arquivos das imagens não vêm (já estão no Cloudflare R2): a API local busca no R2.
#   Isso deixa a cópia com poucos MB e quase não gasta a transferência do Neon.
# - Dados de pessoas são trocados por fictícios: nomes, e-mails, telefone, CPF, nomes das crianças,
#   diário de leitura, mensagens de contato, observações. Livros, edições, quiz e estatísticas ficam iguais.
# - Todas as contas ficam com a senha "gbm-local"; o fim do script lista os e-mails para entrar.
# - O banco local (gbm_development, ou LOCAL_DB) é APAGADO e recriado.
#
# Use de preferência uma conexão só de leitura, criada no painel do Neon (Roles), e nunca a commite.
set -euo pipefail

: "${PROD_DATABASE_URL:?Defina PROD_DATABASE_URL com a conexão do Neon (de preferência de um usuário só de leitura).}"
LOCAL_DB="${LOCAL_DB:-gbm_development}"
# banco local com o mesmo usuário que o Rails usa (backend/config/database.yml); a conexão de produção
# traz host, usuário e senha próprios na URL, que têm prioridade sobre estas variáveis
export PGHOST="${DB_HOST:-localhost}" PGUSER="${DB_USER:-gbm}" PGPASSWORD="${DB_PASSWORD:-gbm}"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

case "$PROD_DATABASE_URL" in
  *localhost*|*127.0.0.1*) [ "${PERMITIR_LOCAL:-}" = 1 ] || { echo "PROD_DATABASE_URL aponta para esta máquina; use PERMITIR_LOCAL=1 só para teste do script."; exit 1; } ;;
esac
for cmd in pg_dump pg_restore psql createdb dropdb; do
  command -v "$cmd" >/dev/null || { echo "Falta o comando $cmd. No Mac: brew install postgresql@17 (e siga as instruções para pôr no PATH)."; exit 1; }
done

echo "1/5 Lendo a produção (sem os arquivos das imagens)..."
pg_dump "$PROD_DATABASE_URL" --format=custom --no-owner --no-acl \
  --exclude-table-data=stored_images --exclude-table-data=sessions --exclude-table-data=login_codes \
  -f "$TMP/producao.dump"
psql "$PROD_DATABASE_URL" -v ON_ERROR_STOP=1 -q -c \
  "\copy (select id, account_id, content_type, byte_size, width, height, created_at, updated_at, r2_key from stored_images) to '$TMP/imagens.csv' csv"

echo "2/5 Recriando o banco local $LOCAL_DB..."
dropdb --if-exists "$LOCAL_DB"
createdb "$LOCAL_DB"
# avisos de dono de extensão são esperados; erro de verdade aparece na conferência do fim
pg_restore --no-owner --no-acl -d "$LOCAL_DB" "$TMP/producao.dump" 2> "$TMP/restore.log" || true
grep -v "must be owner\|already exists\|errors ignored on restore\|^pg_restore: warning\|^pg_restore: error: could not execute query\|^Command was" "$TMP/restore.log" | grep -i "error" && { echo "pg_restore teve erros (acima)."; exit 1; } || true

echo "3/5 Trazendo o registro das imagens (sem os arquivos)..."
psql -d "$LOCAL_DB" -v ON_ERROR_STOP=1 -q <<SQL
alter table stored_images alter column data set default ''::bytea;
\copy stored_images(id, account_id, content_type, byte_size, width, height, created_at, updated_at, r2_key) from '$TMP/imagens.csv' csv
alter table stored_images alter column data drop default;
SQL

echo "4/5 Trocando dados de pessoas por fictícios..."
psql -d "$LOCAL_DB" -v ON_ERROR_STOP=1 -q <<'SQL'
update ar_internal_metadata set value = 'development' where key = 'environment';
update accounts set
  email = 'conta' || id || '@gbm.local',
  name = case when admin then 'Admin ' || id when escritor then 'Escritor ' || id
              when ilustrador then 'Ilustrador ' || id else 'Família ' || id end,
  phone = null, cpf = null, google_sub = null, observacoes = null;
update child_profiles set name = 'Criança ' || id;
update reading_entries set diary = null where diary is not null;
delete from contatos;
update cancellations set comment = null;
update payments set observacao = null;
update activation_codes set code = 'LOCAL' || id;
SQL

echo "5/5 Senha de teste para todas as contas..."
(cd "$RAIZ/backend" && DATABASE_URL="postgresql://$PGUSER:$PGPASSWORD@$PGHOST/$LOCAL_DB" RAILS_ENV=development bin/rails runner \
  'Account.update_all(password_digest: BCrypt::Password.create("gbm-local")); puts "ok"')

echo
echo "Pronto. Banco local $LOCAL_DB com $(psql -d "$LOCAL_DB" -tAc 'select count(*) from titles') livros e $(psql -d "$LOCAL_DB" -tAc 'select count(*) from accounts') contas."
echo "Para entrar (senha: gbm-local):"
psql -d "$LOCAL_DB" -c "select email, case when admin then 'admin' when escritor then 'escritor' when ilustrador then 'ilustrador' else 'pai/mãe' end as papel
  from accounts order by admin desc, escritor desc, ilustrador desc, id limit 12"
