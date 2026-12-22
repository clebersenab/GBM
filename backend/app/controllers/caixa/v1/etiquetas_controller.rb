module Caixa::V1
  class EtiquetasController < BaseController
    rate_limit to: 60, within: 1.minute, only: :show, by: -> { caixa.id },
               with: -> { erro(:too_many_requests, "muitas_consultas") }

    # GET /caixa/v1/etiquetas/:uid
    def show
      uid = CaixaEtiqueta.normalizar(params[:uid])
      return erro(:bad_request, "uid_invalido") unless uid.match?(CaixaEtiqueta::FORMATO)

      etiqueta = CaixaEtiqueta.find_or_create_by!(uid: uid)
      etiqueta.registrar_leitura!(caixa)
      return erro(:gone, "etiqueta_bloqueada") if etiqueta.bloqueada?

      obra = etiqueta.title
      audio = etiqueta.audio
      demo = audio.nil? && caixa.demo? && (audio = CaixaAudio.demonstracao)
      return erro(:not_found, obra ? "audio_indisponivel" : "etiqueta_desconhecida") unless audio

      render json: {
        uid: uid,
        demo: !!demo,
        obra: obra && { id: obra.id, slug: obra.slug, titulo: obra.title },
        audio: audio.como_json
      }
    end
  end
end
