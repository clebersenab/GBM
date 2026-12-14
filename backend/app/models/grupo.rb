# Coleção (livros para ler em qualquer ordem) ou box (volumes em ordem de leitura). Cadastrados no admin.
class Grupo < ApplicationRecord
  TIPOS = %w[colecao box].freeze
  validates :slug, :titulo, presence: true
  validates :slug, uniqueness: true
  validates :tipo, inclusion: { in: TIPOS }

  def arte_url(base) = arte_image_id ? StoredImage.url_de(arte_image_id, base) : arte_path.presence

  # Mesmo formato dos grupos do antigo data/catalogo.json. `visiveis` filtra os livros que estão no catálogo.
  def catalog_view(base, visiveis = nil)
    { "id" => slug, "titulo" => titulo, "tipo" => tipo, "obra_mae" => Title.obra_view(obra_mae, base) || {},
      "arte" => arte_url(base), "vitrine" => vitrine, "descricao" => descricao.to_s,
      "titulos" => visiveis ? titulos.select { |s| visiveis.include?(s) } : titulos }
  end
end
