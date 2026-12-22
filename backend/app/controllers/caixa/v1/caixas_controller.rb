module Caixa::V1
  class CaixasController < BaseController
    skip_before_action :exigir_caixa, only: %i[ativar status]
    rate_limit to: 10, within: 10.minutes, only: :ativar, by: -> { request.remote_ip },
               with: -> { erro(:too_many_requests, "muitas_tentativas") }

    FIRMWARE_RECOMENDADO = "0.2.0".freeze

    # POST /caixa/v1/ativar  { serie, codigo, firmware }
    def ativar
      c = ::Caixa.find_by(serie: params.require(:serie).to_s.strip.upcase)
      return erro(:unauthorized, "codigo_invalido") unless c&.codigo_confere?(params.require(:codigo))
      return erro(:conflict, "caixa_bloqueada") if c.bloqueada?
      token = c.gerar_token!
      c.contato!(params[:firmware])
      render json: { token: token, caixa_id: c.id, demo: c.demo }
    end

    # GET /caixa/v1/status (sem token)
    def status
      render json: {
        hora: Time.current.utc.iso8601,
        base_url: "#{request.base_url}/caixa/v1",
        firmware_recomendado: FIRMWARE_RECOMENDADO
      }
    end
  end
end
