# Coleções e boxes: nome, descrição, arte, obra semente, se aparecem na landing e os livros que fazem parte.
# No box, a ordem dos livros é a ordem de leitura (volume 1, 2, ...).
module Admin
  class GruposController < ApplicationController
    include Organizacao
    before_action :require_admin

    def index
      render json: { grupos: Grupo.order(:position, :id).map { |g| view(g) }, livros: livros_view }
    end

    def create
      g = Grupo.new(attrs)
      g.slug = params[:slug].presence || "#{g.tipo == 'box' ? 'box' : 'colecao'}-#{g.titulo.to_s.parameterize}"
      g.position = (Grupo.maximum(:position) || 0) + 1
      g.save!
      render json: view(g), status: :created
    end

    def update
      g = Grupo.find(params[:id])
      g.update!(attrs)
      render json: view(g)
    end

    def destroy
      Grupo.find(params[:id]).destroy!
      head :no_content
    end

    private

    def attrs
      a = params.permit(:titulo, :tipo, :descricao, :vitrine, :arte_image_id).to_h
      a[:titulos] = slugs(params[:titulos]) if params.key?(:titulos)
      if params.key?(:obra_mae)
        o = params[:obra_mae].respond_to?(:permit) ? params[:obra_mae].permit(:titulo, :autor, :tipo, :idade, :sobre, :imagem_id).to_h : {}
        a[:obra_mae] = o.compact_blank
      end
      a
    end

    def view(g)
      g.catalog_view(request.base_url).merge("db_id" => g.id, "arte_image_id" => g.arte_image_id, "obra_mae_raw" => g.obra_mae)
    end
  end
end
