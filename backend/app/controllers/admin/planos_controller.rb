# Gestão dos planos de assinatura: nome, periodicidade, valor, se renova sozinho e se está à venda.
# Plano em uso não é apagado: é desativado.
module Admin
  class PlanosController < ApplicationController
    before_action :require_admin

    def index = render(json: Plan.order(:meses, :preco_centavos).map(&:view))

    def create
      p = Plan.new(attrs)
      p.slug = params[:slug].presence || p.nome.to_s.parameterize
      p.save!
      render json: p.view, status: :created
    end

    def update
      p = Plan.find(params[:id])
      p.update!(attrs)
      render json: p.view
    end

    private

    def attrs
      a = params.permit(:nome, :meses, :recorrente, :ativo, :idiomas).to_h
      a[:preco_centavos] = (params[:preco].to_s.tr(",", ".").to_d * 100).round if params.key?(:preco)
      a
    end
  end
end
