module Admin
  class PainelController < ApplicationController
    before_action :require_admin

    # GET /admin/painel?mes=AAAA-MM
    def show = render(json: Painel.new(params[:mes]).to_h)
  end
end
