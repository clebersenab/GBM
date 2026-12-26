# Traduções em arquivo (content/traducoes/<slug>.<idioma>.json). Os textos dos livros não ficam no repositório, que é público:
# as traduções entram pelo admin (PUT /admin/titles/:id/traducoes/:idioma). Este importador fica para uso local.
# e carregadas no banco a cada inicialização da API. Um arquivo só é carregado de novo quando muda.
class TraducoesArquivo
  DIR = Rails.root.join("content", "traducoes")
  NOME = /\A([a-z0-9][a-z0-9-]*)\.(#{Idiomas::TRADUZIDOS.join('|')})\.json\z/

  def self.importar!(dir = DIR)
    Dir.glob(dir.join("*.json")).sort.filter_map do |path|
      m = File.basename(path).match(NOME) or next
      slug, idioma = m[1], m[2]
      title = Title.find_by(slug: slug) or next
      bruto = File.read(path)
      dados = JSON.parse(bruto)
      digest = Digest::SHA256.hexdigest(bruto)[0, 16]
      next if title.traducao(idioma)&.dig("arquivo") == digest
      title.update_columns(traducoes: title.traducoes.to_h.merge(idioma => dados.merge("arquivo" => digest)), updated_at: Time.current)
      "#{slug}.#{idioma}"
    end
  end
end
