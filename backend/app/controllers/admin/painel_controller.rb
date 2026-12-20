module Admin
  class PainelController < ApplicationController
    before_action :require_admin

    # GET /admin/painel?mes=AAAA-MM
    def show = render(json: Painel.new(params[:mes]).to_h)

    # GET /admin/painel/ranking?mes=AAAA-MM: todos os livros, com posição e movimento em relação a ontem.
    def ranking = render(json: Painel.new(params[:mes]).ranking_h)
  end
end
