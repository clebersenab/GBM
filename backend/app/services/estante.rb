# Estante do futuro de uma criança: a obra semente de cada livro do GBM que ela leu e de que gostou
# (marcou "Gostou?" com sim),
# com a idade a partir da qual poderá ler (ou assistir) o clássico de verdade.
class Estante
  def initialize(profile, base)
    @profile = profile
    @base = base
  end

  def to_h
    entries = @profile.reading_entries.where(status: "lido", liked: true).includes(:title).order(:finished_at)
    obras = entries.filter_map do |e|
      o = e.title.obra_mae
      next unless o.is_a?(Hash) && o["titulo"].present?
      { slug: e.title.slug, livro: e.title.title, capa: e.title.capa_url(@base), lido_em: e.finished_at,
        reencontrado_em: e.reencontrado_em, obra: o["titulo"], autor: o["autor"], tipo: o["tipo"].presence || "livro",
        idade: o["idade"].to_s[/\d+/]&.to_i, sobre: o["sobre"].presence,
        imagem: o["imagem_id"].present? ? StoredImage.url_de(o["imagem_id"], @base) : nil }
    end
    { birth_year: @profile.birth_date&.year || @profile.birth_year, birth_date: @profile.birth_date, obras: obras }
  end
end
