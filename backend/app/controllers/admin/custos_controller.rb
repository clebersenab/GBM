module Admin
  class CustosController < ApplicationController
    before_action :require_admin

    # GET /admin/custos?mes=AAAA-MM -> custo de infraestrutura do mês (DigitalOcean e Cloudflare), em dólar
    def show = render(json: CustosInfra.new(params[:mes]).to_h)
  end
end
