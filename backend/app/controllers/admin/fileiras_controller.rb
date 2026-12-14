# Fileiras (categorias) do catálogo: o que cada uma é, a regra que sugere os livros sozinha
# e os livros incluídos ou tirados à mão. "landing" diz se a fileira também aparece na página de apresentação.
module Admin
  class FileirasController < ApplicationController
    include Organizacao
    before_action :require_admin

    def index
      nomes_grupos = Grupo.pluck(:slug, :titulo).to_h
      render json: {
        fileiras: Fileira.order(:position, :id).map { |f| view(f, nomes_grupos) },
        livros: livros_view,
        regras: Fileira::REGRAS, obra_tipos: Fileira::OBRA_TIPOS,
        valores: Catalog.static["valores"], caminhos: Catalog.static["caminhos"],
        grupos: Grupo.order(:position, :id).map { |g| { slug: g.slug, titulo: g.titulo, tipo: g.tipo, membros: g.titulos } },
      }
    end

    def create
      f = Fileira.new(attrs)
      f.slug = f.nome.to_s.parameterize
      f.position = (Fileira.maximum(:position) || 0) + 1
      f.save!
      render json: view(f), status: :created
    end

    def update
      f = Fileira.find(params[:id])
      f.update!(attrs)
      render json: view(f)
    end

    def destroy
      Fileira.find(params[:id]).destroy!
      head :no_content
    end

    private

    def attrs
      a = params.permit(:nome, :descricao, :landing, :position).to_h
      a[:regra] = { "tipo" => params.dig(:regra, :tipo).to_s.presence || "nenhuma", "valor" => params.dig(:regra, :valor).to_s } if params.key?(:regra)
      a[:incluidos] = slugs(params[:incluidos]) if params.key?(:incluidos)
      a[:excluidos] = slugs(params[:excluidos]) if params.key?(:excluidos)
      a
    end

    def view(f, nomes_grupos = Grupo.pluck(:slug, :titulo).to_h)
      { id: f.id, slug: f.slug, nome: f.nome, descricao: f.descricao.to_s, regra: f.regra, regra_texto: f.regra_texto(nomes_grupos),
        incluidos: f.incluidos, excluidos: f.excluidos, landing: f.landing, position: f.position,
        automaticos: f.automaticos(livros, grupos_por_slug), membros: f.membros(livros, grupos_por_slug) }
    end
  end
end
