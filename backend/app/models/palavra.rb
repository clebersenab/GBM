# Minhas palavras: cada palavra ou expressão que a criança tocou no balão de tradução, por idioma.
# Tocar de novo na mesma palavra só conta mais uma vez; a lista mostra as mais recentes primeiro.
class Palavra < ApplicationRecord
  belongs_to :child_profile
  belongs_to :title, optional: true

  validates :idioma, inclusion: { in: Idiomas::TRADUZIDOS }
  validates :termo, :traducao, presence: true, length: { maximum: 80 }
  validates :chave, presence: true

  before_validation { self.chave = Idiomas.chave(termo) }

  def self.registrar!(profile, idioma:, termo:, traducao:, title: nil)
    chave = Idiomas.chave(termo)
    p = profile.palavras.find_or_initialize_by(idioma: idioma, chave: chave)
    if p.new_record?
      p.assign_attributes(termo: termo.to_s.strip, traducao: traducao.to_s.strip, title: title)
    else
      p.vezes += 1
    end
    p.save!
    p
  rescue ActiveRecord::RecordNotUnique
    retry
  end

  def view = { id: id, idioma: idioma, termo: termo, traducao: traducao, vezes: vezes, livro: title&.slug, livro_titulo: title&.titulo_em(idioma), em: updated_at }
end
