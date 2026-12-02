require "net/http"

# Entrega o PDF por um link assinado de curta duração, carimbado com o nome e o e-mail de quem baixou.
# O PDF fica no site (Vercel, em /arquivos/); o armazenamento definitivo entra depois.
class FilesController < ApplicationController
  allow_anonymous only: :show
  LINK_TTL = 5.minutes

  def self.verifier = Rails.application.message_verifier("gbm-pdf")

  def show
    data = self.class.verifier.verified(params[:token])
    return render(json: { error: "link expirado" }, status: :gone) unless data
    title = Title.find(data["t"])
    path = pdf_local(title)
    return render(json: { error: "PDF ainda não disponível" }, status: :not_found) unless path
    account = Account.find(data["a"])
    send_data PdfStamp.call(path.to_s, PdfStamp.label_for(account)), type: "application/pdf", filename: "#{title.slug}.pdf"
  end

  private

  # O PDF digital fica no site (arquivos["digital"]); a API baixa uma vez e guarda em tmp/ até o endereço mudar.
  # Sem endereço, vale o arquivo antigo em storage/pdfs/.
  def pdf_local(title)
    if (url = title.arquivo_url("digital"))
      cache = Rails.root.join("tmp", "pdfs", "#{Digest::SHA256.hexdigest(url)}.pdf")
      return cache if cache.exist?
      FileUtils.mkdir_p(cache.dirname)
      resp = Net::HTTP.get_response(URI(url))
      return nil unless resp.is_a?(Net::HTTPSuccess) && resp.body.start_with?("%PDF")
      File.binwrite(cache, resp.body)
      return cache
    end
    path = title.pdf_path.present? && Rails.root.join("storage", "pdfs", File.basename(title.pdf_path))
    path if path && File.exist?(path)
  rescue StandardError => e
    Rails.logger.warn("PDF de #{title.slug} indisponível: #{e.message}")
    nil
  end
end
