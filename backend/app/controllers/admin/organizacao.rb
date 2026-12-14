# Peças comuns das telas de coleções, fileiras e vitrine: a lista de livros que podem entrar.
module Admin
  module Organizacao
    private

    def livros
      @livros ||= Title.visible.order(:position, :id).to_a
    end

    def livros_view
      livros.map do |t|
        { slug: t.slug, titulo: t.title, capa: t.capa_url(request.base_url), publicado: t.published?,
          obra_tipo: t.obra_mae.is_a?(Hash) ? t.obra_mae["tipo"] : nil, valores: t.valores, caminhos: t.caminhos }
      end
    end

    def grupos_por_slug
      @grupos_por_slug ||= Grupo.all.each_with_object(Hash.new { |h, k| h[k] = [] }) { |g, h| g.titulos.each { |s| h[s] << g.slug } }
    end

    def slugs(v) = Array(v).map(&:to_s).map(&:strip).reject(&:blank?).uniq
  end
end
