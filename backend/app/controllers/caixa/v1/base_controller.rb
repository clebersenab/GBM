# API da caixa de áudio (/caixa/v1). Não usa a sessão das famílias: a caixa tem um token próprio,
# recebido em POST /ativar e enviado em "Authorization: Bearer cx_...".
module Caixa::V1
  class BaseController < ActionController::API
    before_action :exigir_caixa

    rescue_from ActionController::ParameterMissing do |e|
      erro(:bad_request, "parametro_faltando", e.param.to_s)
    end

    private

    attr_reader :caixa

    def exigir_caixa
      token = request.authorization.to_s[/\ABearer (.+)\z/, 1]
      @caixa = ::Caixa.por_token(token)
      return erro(:unauthorized, "token_invalido") unless @caixa
      @caixa.contato!(request.headers["X-Firmware"])
    end

    def erro(status, codigo, detalhe = nil)
      corpo = { erro: codigo }
      corpo[:detalhe] = detalhe if detalhe
      render json: corpo, status: status
    end
  end
end
