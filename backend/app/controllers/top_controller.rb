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
end
