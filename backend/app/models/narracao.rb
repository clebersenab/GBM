# Narração de uma obra em um idioma. Roteiro: { modelo, voz, vozes_audicao, paginas_audicao,
# narradora: { estilo_base }, silencio: { entre_falas_s, fim_de_pagina_s }, paginas: [{ pagina, falas: [{ estilo, texto }] }] }.
# O texto de cada página no roteiro é o do livro, palavra por palavra: só entram marcas de leitura entre <>.
class Narracao < ApplicationRecord
  self.table_name = "narracoes"
  belongs_to :title

  STATUS = %w[rascunho gerando pronta aprovada erro].freeze
  MARCA = /<[^<>]+>/
  validates :status, inclusion: { in: STATUS }

  def self.do_leitor(title_id, idioma = Idiomas::ORIGEM) = find_by(title_id: title_id, idioma: idioma, status: "aprovada")

  # Completa = áudio de todas as páginas e o tempo de cada palavra marcado. Só então vai para o leitor.
  def sincronizada? = paginas.present? && paginas.all? { |p| p["palavras"].present? }

  # Segundos que faltam para a tarefa em andamento terminar, pelo ritmo das páginas já feitas
  # (antes da primeira, uma média de 30 s por página).
  def falta_s
    return nil unless tarefa.present? && total.to_i.positive?
    if tarefa == "alinhar" # fila de até 5 min no GitHub Actions + preparo (~2 min) + ~4 s por página
      fim = (tarefa_iniciada_em || Time.current) + 5.minutes + 120 + total * 4
      return [(fim - Time.current).round, 30].max
    end
    feitos = progresso.to_i
    ritmo = feitos.positive? && tarefa_iniciada_em ? (Time.current - tarefa_iniciada_em) / feitos : 30
    [(total - feitos) * ritmo, 0].max.round
  end

  def falas_total = Array(roteiro["paginas"]).sum { |p| Array(p["falas"]).size }

  def self.normal(t) = t.to_s.gsub(MARCA, " ").gsub(/==|!!|\*/, "").unicode_normalize(:nfc).gsub(/\s+/, " ").strip

  # Texto de cada página no idioma desta narração (português ou a tradução publicada).
  def textos_do_livro
    return title.pages.map(&:text) if idioma == Idiomas::ORIGEM
    Array(title.traducao(idioma)&.dig("paginas")).map { |p| p["texto"].to_s }
  end

  # Diferenças entre o roteiro e o texto publicado: lista vazia quando nenhuma palavra mudou.
  def conferir
    textos = textos_do_livro
    pags = Array(roteiro["paginas"])
    erros = []
    erros << "o livro tem #{textos.size} páginas e o roteiro tem #{pags.size}" if textos.size != pags.size
    pags.zip(textos).each_with_index do |(p, original), i|
      next unless p && original
      dito = self.class.normal(Array(p["falas"]).map { |f| f["texto"] }.join(" "))
      erros << "página #{i + 1}: o texto do roteiro não é o mesmo do livro" if dito != self.class.normal(original)
      erros << "página #{i + 1}: há fala sem estilo" if Array(p["falas"]).any? { |f| f["estilo"].blank? }
    end
    erros
  end

  def admin_view
    {
      id: id, idioma: idioma, status: status, tarefa: tarefa, progresso: progresso, total: total, erro: erro,
      falta_s: falta_s, sincronizada: sincronizada?,
      voz: voz || roteiro["voz"], modelo: modelo || roteiro["modelo"], vozes_audicao: Array(roteiro["vozes_audicao"]),
      paginas_audicao: Array(roteiro["paginas_audicao"]), falas: falas_total, paginas_roteiro: Array(roteiro["paginas"]).size,
      divergencias: roteiro.present? ? conferir : [], audicao: audicao, paginas: paginas,
      livro: livro_url && { url: livro_url, bytes: livro_bytes, duracao_s: livro_duracao_s },
      aprovada_em: aprovada_em&.iso8601, atualizada_em: updated_at.iso8601
    }
  end
end
