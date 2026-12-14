# Vitrine: os livros que aparecem na página de apresentação (landing). Entram sozinhos os do catálogo com capa;
# o admin inclui ou tira à mão.
module Admin
  class VitrineController < ApplicationController
    include Organizacao
    before_action :require_admin

    def show = render(json: view)

    def update
      v = Ajuste["vitrine"]
      v["descricao"] = params[:descricao].to_s if params.key?(:descricao)
      v["incluidos"] = slugs(params[:incluidos]) if params.key?(:incluidos)
      v["excluidos"] = slugs(params[:excluidos]) if params.key?(:excluidos)
      Ajuste["vitrine"] = v
      render json: view
    end

    private

    def view
      v = Ajuste["vitrine"]
      auto = livros.select { |t| t.capa_url(request.base_url).present? }.map(&:slug)
      { descricao: v["descricao"].to_s, regra_texto: "Entram sozinhos os livros do catálogo (publicados ou em breve) que já têm capa.",
        incluidos: Array(v["incluidos"]), excluidos: Array(v["excluidos"]), automaticos: auto,
        membros: Ajuste.vitrine_membros(livros, request.base_url), livros: livros_view }
    end
  end
end
