# Tradução de uma obra (inglês ou espanhol), enviada pelo admin e guardada só no banco: o texto do livro não vai
# para o repositório, que é público. Formato igual ao de content/traducoes (titulo, sinopse, obra_sobre, paginas,
# quiz, vocabulario, dicionario, origem).
module Admin
  class TraducoesController < ApplicationController
    before_action :require_admin

    # PUT /admin/titles/:title_id/traducoes/:idioma { traducao: JSON }
    def update
      title = Title.find(params[:title_id])
      idioma = params[:idioma]
      return render(json: { error: "Idioma inválido." }, status: :unprocessable_entity) unless Idiomas::TRADUZIDOS.include?(idioma)
      dados = params[:traducao].is_a?(String) ? JSON.parse(params[:traducao]) : params.require(:traducao).to_unsafe_h
      paginas = Array(dados["paginas"])
      return render(json: { error: "A tradução tem #{paginas.size} páginas e o livro tem #{title.pages.size}." }, status: :unprocessable_entity) if paginas.size != title.pages.size
      vazias = paginas.each_with_index.filter_map { |p, i| i + 1 if p["texto"].blank? }
      return render(json: { error: "Páginas sem texto: #{vazias.join(', ')}." }, status: :unprocessable_entity) if vazias.any?
      title.update!(traducoes: title.traducoes.to_h.merge(idioma => dados.merge("arquivo" => "admin")))
      render json: { idioma: idioma, estado: title.traducao_estado(idioma) }
    rescue JSON::ParserError
      render json: { error: "A tradução não é um JSON válido." }, status: :unprocessable_entity
    end
  end
end
