class ImagesController < ApplicationController
  allow_anonymous

  # GET /images/:id -> a imagem nunca muda (troca de imagem = novo id).
  # Com cópia conferida no R2, redireciona para lá: o banco só lê uma linha pequena, sem o arquivo.
  # O redirecionamento tem cache de um dia (e não de um ano) para o plano de volta (R2_SERVIR=0) valer logo.
  def show
    img = StoredImage.find(params[:id])
    response.headers["Cross-Origin-Resource-Policy"] = "cross-origin"
    if img.r2_key.present? && R2.servir?
      response.headers["Cache-Control"] = "public, max-age=86400"
      return redirect_to(R2.url(img.r2_key), allow_other_host: true, status: :found)
    end

    arquivo = StoredImage.com_arquivo.where(id: img.id).pick(:data)
    response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    send_data arquivo, type: img.content_type, disposition: "inline"
  end
end
