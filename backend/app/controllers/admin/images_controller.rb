module Admin
  class ImagesController < ApplicationController
    before_action :require_staff

    # POST /admin/images (multipart: file; opcional: analise em JSON, calculada no navegador) -> { id, url }
    def create
      file = params.require(:file)
      img = StoredImage.from_upload(file, current_account)
      if params[:analise].present?
        an = StoredImage.analise_valida(JSON.parse(params[:analise])) rescue nil
        img.update_column(:analise, an) if an
      end
      render json: { id: img.id, url: img.url(request.base_url) }, status: :created
    end

    # PATCH /admin/images/:id { protegida: [x0,x1,y0,y1], analise: { cores: {base,topo,esq,dir}, mov_y: [], mov_x: [] } }
    def update
      img = StoredImage.find(params[:id])
      dados = {}
      dados[:protegida] = StoredImage.protegida_valida(params[:protegida]) if params.key?(:protegida)
      dados[:analise] = StoredImage.analise_valida(params[:analise]) if params.key?(:analise)
      img.update_columns(dados) if dados.any?
      render json: { id: img.id, protegida: img.protegida, analise: img.analise }
    rescue ArgumentError, TypeError => e
      render json: { error: e.message }, status: :unprocessable_entity
    end
  end
end
