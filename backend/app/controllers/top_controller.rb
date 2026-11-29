# Top 10 do GBM: livros que mais perfis diferentes começaram ou terminaram, desde sempre (um por perfil).
# Sempre devolve 10: no empate (inclusive todos com zero), vem primeiro o título cadastrado antes (posição no catálogo).
class TopController < ApplicationController
  # GET /titles/top
  def index
    readers = "COUNT(DISTINCT reading_entries.child_profile_id)"
    rows = Title.visible.joins(<<~SQL.squish)
      LEFT JOIN reading_entries ON reading_entries.title_id = titles.id
        AND reading_entries.status IN ('lendo', 'lido')
    SQL
      .group("titles.id", "titles.slug")
      .order(Arel.sql("#{readers} DESC, titles.position ASC, titles.id ASC"))
      .limit(10)
      .pluck("titles.slug", Arel.sql(readers))
    render json: { items: rows.map { |slug, n| { slug: slug, readers: n } } }
  end

  # GET /titles/em-alta
  # Em alta: livros publicados que mais perfis diferentes começaram ou terminaram nos últimos 30 dias.
  # Só entra quem teve pelo menos uma leitura no período; pode devolver menos de 10.
  EM_ALTA_JANELA = 30.days

  def em_alta
    since = Title.connection.quote(EM_ALTA_JANELA.ago)
    readers = "COUNT(DISTINCT reading_entries.child_profile_id)"
    rows = Title.where(status: "publicado").joins(<<~SQL.squish)
      INNER JOIN reading_entries ON reading_entries.title_id = titles.id
        AND reading_entries.status IN ('lendo', 'lido')
        AND COALESCE(reading_entries.started_at, reading_entries.updated_at) >= #{since}
    SQL
      .group("titles.id", "titles.slug")
      .order(Arel.sql("#{readers} DESC, MAX(COALESCE(reading_entries.started_at, reading_entries.updated_at)) DESC, titles.id DESC"))
      .limit(10)
      .pluck("titles.slug", Arel.sql(readers))
    render json: { days: EM_ALTA_JANELA.in_days.to_i, items: rows.map { |slug, n| { slug: slug, readers: n } } }
  end
end
